import type { IPasarelaPagos, IPublicadorEventos, IServicioCorreo, MetodoPagoEnLinea, ResultadoPago } from '../../../dominio/contratos/servicios_externos';
import type { IRepositorioEntidad, Registro } from '../../../dominio/contratos/repositorio';
import { ErrorAplicacion, ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from '../../../dominio/errores';
import { METODO_DONACION_ESPECIE, TIPO_DONACION_MONETARIA, obtener_etiqueta } from '../../../dominio/reglas/catalogos';
import { TRANSICIONES_DONACION } from '../../../dominio/reglas/recursos_y_fondos';
import { ESQUEMA_DONACION, ESQUEMA_DONACION_EN_LINEA, ESQUEMA_ESTADO_DONACION, ESQUEMA_RESPUESTA_PAGO } from '../../../dominio/validacion/esquemas';
import { validar_datos } from '../../../dominio/validacion/validador';
import { nombre_completo, type ContextoSolicitud, type ParametrosConsulta, type RespuestaListado } from '../../dto/contexto';
import type { RepositoriosAplicacion } from '../../dto/repositorios';
import type { IRegistroAuditoria } from '../../puertos/registros';
import { ServicioEntidad } from '../comun/ServicioEntidad';
import type { IFondosDonaciones } from '../../puertos/integraciones';
import { exigir_emergencia_abierta } from '../comun/reglas_relaciones';
import type { IRegistroHistorial } from '../../puertos/registros';

const ESTADOS_DONACION_EDITABLES = ['registrada', 'en_verificacion'];

/**
 * Donaciones (RF18) como REGISTRO ADMINISTRATIVO: no hay integración bancaria y ninguna
 * donación se confirma automáticamente. Inician "registrada" y sólo un funcionario o
 * administrador cambia su estado. Las confirmadas no se editan ni eliminan: se anulan.
 */
export class ServicioDonaciones extends ServicioEntidad {
  private readonly _historial: IRegistroHistorial;
  private readonly _fondos: IFondosDonaciones | null;
  private readonly _emergencias: IRepositorioEntidad;
  private readonly _pasarela: IPasarelaPagos | null;
  private readonly _correo: IServicioCorreo | null;

  constructor(
    repositorios: RepositoriosAplicacion,
    auditoria: IRegistroAuditoria,
    publicador: IPublicadorEventos,
    historial: IRegistroHistorial,
    fondos: IFondosDonaciones | null = null,
    pagos: { pasarela: IPasarelaPagos; correo: IServicioCorreo } | null = null,
  ) {
    super(
      {
        entidad: 'donaciones',
        nombre: 'La donación',
        repositorio: repositorios.donaciones,
        esquema_creacion: ESQUEMA_DONACION,
        esquema_edicion: ESQUEMA_DONACION,
        permiso_lectura: 'consultar_informacion_operativa',
        permiso_escritura: 'registrar_donaciones',
        campos_busqueda: ['tipo', 'metodo_pago', 'descripcion'],
        filtros: {
          catastrofe_id: 'catastrofe_id',
          centro_donacion_id: 'centro_donacion_id',
          tipo: 'tipo',
          estado: 'estado',
          metodo_pago: 'metodo_pago',
        },
        ordenes: ['fecha', 'valor', 'estado', 'tipo'],
        orden_predeterminado: { campo: 'fecha', direccion: 'desc' },
        campo_fecha: 'fecha',
        // Datos personales del donante: el rol usuario no los recibe.
        campos_restringidos: ['usuario_id', 'donante_nombre', 'registrado_por'],
        // El frontend no duplica las reglas: recibe qué transiciones admite cada donación y si se puede editar.
        enriquecer: (registro) => ({
          ...registro,
          transiciones_permitidas: [...(TRANSICIONES_DONACION[String(registro.estado)] ?? [])],
          es_editable: ESTADOS_DONACION_EDITABLES.includes(String(registro.estado)),
        }),
        relaciones: [
          { campo: 'catastrofe_id', repositorio: repositorios.emergencias, nombre: 'La emergencia' },
          { campo: 'centro_donacion_id', repositorio: repositorios.centros, nombre: 'El centro de donación' },
          { campo: 'usuario_id', repositorio: repositorios.usuarios, nombre: 'La cuenta del donante' },
        ],
        aplicar_reglas: async (datos, existente, contexto) => {
          if (existente && !ESTADOS_DONACION_EDITABLES.includes(String(existente.estado))) {
            throw new ErrorConflicto(
              `Una donación en estado "${obtener_etiqueta(String(existente.estado))}" no se puede editar; registra una anulación si corresponde.`,
            );
          }
          // EP-03 / HU-041: no se dona a una emergencia finalizada.
          if (!existente || String(datos.catastrofe_id) !== String(existente.catastrofe_id)) {
            await exigir_emergencia_abierta(repositorios.emergencias, datos.catastrofe_id);
          }
          const errores: Record<string, string> = {};
          if (datos.tipo === TIPO_DONACION_MONETARIA) {
            if (datos.metodo_pago === METODO_DONACION_ESPECIE) errores.metodo_pago = 'Una donación monetaria no puede registrarse en especie.';
            if (Number(datos.valor) < 1) errores.valor = 'El valor de una donación monetaria debe ser mayor que cero.';
          } else if (datos.metodo_pago !== METODO_DONACION_ESPECIE) {
            errores.metodo_pago = 'Las donaciones en bienes se registran con el método "Especie" (el valor es estimado).';
          }
          if (new Date(String(datos.fecha)).getTime() > Date.now() + 3_600_000) errores.fecha = 'La fecha no puede estar en el futuro.';
          if (Object.keys(errores).length > 0) throw new ErrorValidacion(errores);
          return existente ? datos : { ...datos, estado: 'registrada', registrado_por: contexto.usuario.id };
        },
        antes_de_eliminar: async (registro) => {
          if (registro.estado !== 'registrada') {
            throw new ErrorConflicto('Sólo se eliminan donaciones recién registradas. Para conservar la trazabilidad, anula la donación.');
          }
        },
      },
      auditoria,
      publicador,
    );
    this._historial = historial;
    this._fondos = fondos;
    this._emergencias = repositorios.emergencias;
    this._pasarela = pagos?.pasarela ?? null;
    this._correo = pagos?.correo ?? null;
  }

  /**
   * HU-041: el ciudadano elige emergencia, valor y método de pago. La donación queda "pendiente"
   * hasta que la pasarela responda (HU-044). Nunca se dona a una emergencia finalizada.
   */
  async donar_en_linea(
    entrada: unknown,
    contexto: ContextoSolicitud,
  ): Promise<{ donacion: Registro; referencia: string; pasarela_simulada: boolean }> {
    this.exigir_permiso(contexto, 'donar');
    if (!this._pasarela) throw new ErrorAplicacion('SERVICIO_EXTERNO', 'La pasarela de pagos no está disponible en este momento.');
    const validacion = validar_datos(entrada, ESQUEMA_DONACION_EN_LINEA);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const emergencia = await exigir_emergencia_abierta(this._emergencias, validacion.datos.catastrofe_id);
    const creada = await this.definicion.repositorio.crear({
      catastrofe_id: emergencia.id,
      usuario_id: contexto.usuario.id,
      donante_nombre: nombre_completo(contexto),
      tipo: TIPO_DONACION_MONETARIA,
      metodo_pago: validacion.datos.metodo_pago,
      valor: validacion.datos.valor,
      fecha: new Date().toISOString(),
      estado: 'pendiente',
      origen: 'en_linea',
      registrado_por: contexto.usuario.id,
    });
    let referencia: string;
    try {
      ({ referencia } = await this._pasarela.iniciar_pago({
        donacion_id: creada.id,
        valor: Number(validacion.datos.valor),
        metodo_pago: validacion.datos.metodo_pago as MetodoPagoEnLinea,
        correo_donante: contexto.usuario.correo,
      }));
    } catch (error) {
      await this.definicion.repositorio.actualizar_si(creada.id, [{ campo: 'estado', operador: 'igual', valor: 'pendiente' }], {
        establecer: { estado: 'rechazada', fecha_respuesta_pago: new Date().toISOString() },
      });
      throw error;
    }
    const con_referencia = (await this.definicion.repositorio.actualizar_si(creada.id, [], { establecer: { referencia_pago: referencia } })) ?? creada;
    await this._historial.registrar('donaciones', creada.id, null, 'pendiente', contexto, `Pago iniciado (${String(validacion.datos.metodo_pago)})`);
    this.notificar_cambio_estado(creada.id);
    return { donacion: this.presentar(con_referencia, contexto), referencia, pasarela_simulada: this._pasarela.es_simulada };
  }

  /**
   * Respuesta de la pasarela de pagos en MODO PRUEBA: la envía la pantalla de pago simulada y sólo
   * para donaciones del propio usuario. Con una pasarela real, esta respuesta llega por su webhook firmado.
   */
  async responder_pago_simulado(entrada: unknown, contexto: ContextoSolicitud): Promise<Registro> {
    this.exigir_permiso(contexto, 'donar');
    if (!this._pasarela?.es_simulada) throw new ErrorAplicacion('SIN_PERMISO', 'La pasarela de pagos de prueba no está habilitada.');
    const validacion = validar_datos(entrada, ESQUEMA_RESPUESTA_PAGO);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const donacion = await this.definicion.repositorio.buscar_uno([{ campo: 'referencia_pago', operador: 'igual', valor: String(validacion.datos.referencia) }]);
    if (!donacion || String(donacion.usuario_id) !== contexto.usuario.id) throw new ErrorNoEncontrado('La donación');
    return this.procesar_respuesta_pago(donacion, validacion.datos.resultado as ResultadoPago, contexto);
  }

  /**
   * HU-044 / HU-048: aprobado → "confirmada", suma a los fondos y se envía el correo de confirmación;
   * rechazado → "rechazada" y no suma. Idempotente: una respuesta repetida no cambia nada.
   */
  async procesar_respuesta_pago(donacion: Registro, resultado: ResultadoPago, contexto: ContextoSolicitud): Promise<Registro> {
    if (donacion.estado !== 'pendiente') return this.presentar(donacion, contexto);
    const destino = resultado === 'aprobado' ? 'confirmada' : 'rechazada';
    const actualizada = await this.definicion.repositorio.actualizar_si(donacion.id, [{ campo: 'estado', operador: 'igual', valor: 'pendiente' }], {
      establecer: { estado: destino, fecha_respuesta_pago: new Date().toISOString() },
    });
    if (!actualizada) return this.presentar(await this.obtener_registro(donacion.id), contexto);
    if (destino === 'confirmada' && this._fondos) {
      try {
        await this._fondos.ingresar_donacion(actualizada, contexto);
      } catch (error) {
        await this.definicion.repositorio.actualizar_si(donacion.id, [{ campo: 'estado', operador: 'igual', valor: 'confirmada' }], {
          establecer: { estado: 'pendiente', fecha_respuesta_pago: null },
        });
        throw error;
      }
    }
    await this._historial.registrar('donaciones', donacion.id, 'pendiente', destino, contexto, `Respuesta de la pasarela: ${resultado}`);
    if (destino === 'confirmada') await this._enviar_confirmacion(actualizada, contexto);
    this.notificar_cambio_estado(donacion.id);
    return this.presentar(actualizada, contexto);
  }

  private async _enviar_confirmacion(donacion: Registro, contexto: ContextoSolicitud): Promise<void> {
    if (!this._correo) return;
    const emergencia = await this._emergencias.obtener(String(donacion.catastrofe_id));
    const valor = `$${Number(donacion.valor).toLocaleString('es-CO')}`;
    const titulo = String(emergencia?.titulo ?? 'la emergencia');
    const seguro = (texto: string) => texto.replace(/[<>&]/g, '');
    const resultado = await this._correo.enviar({
      destinatario: contexto.usuario.correo,
      asunto: 'SGRICN · Tu donación fue confirmada',
      texto: `Hola ${contexto.usuario.nombre}. Tu donación de ${valor} para "${titulo}" fue confirmada. Referencia: ${String(donacion.referencia_pago ?? '')}. ¡Gracias por tu aporte!`,
      html: `<p>Hola ${seguro(contexto.usuario.nombre)}.</p><p>Tu donación de <strong>${valor}</strong> para «${seguro(titulo)}» fue confirmada.</p><p>Referencia: ${seguro(String(donacion.referencia_pago ?? ''))}</p><p>¡Gracias por tu aporte!</p>`,
    });
    if (!resultado.enviado) console.warn(`[donaciones] Correo de confirmación NO verificado para la donación ${donacion.id}: ${resultado.detalle}`);
  }

  /** HU-043: historial de donaciones del propio usuario con emergencia, valor, fecha y estado. */
  async mis_donaciones(parametros: ParametrosConsulta, contexto: ContextoSolicitud): Promise<RespuestaListado> {
    this.exigir_permiso(contexto, 'donar');
    const consulta = this.construir_consulta({ pagina: parametros.pagina, limite: parametros.limite, estado: parametros.estado });
    consulta.condiciones.push({ campo: 'usuario_id', operador: 'igual', valor: contexto.usuario.id });
    consulta.orden = { campo: 'fecha', direccion: 'desc' };
    const pagina = await this.definicion.repositorio.listar(consulta);
    const titulos = new Map<string, string>();
    for (const id of new Set(pagina.elementos.map((registro) => String(registro.catastrofe_id)))) {
      titulos.set(id, String((await this._emergencias.obtener(id))?.titulo ?? 'Emergencia no disponible'));
    }
    return {
      ...pagina,
      elementos: pagina.elementos.map((registro) => ({
        id: registro.id,
        catastrofe_id: registro.catastrofe_id,
        emergencia_titulo: titulos.get(String(registro.catastrofe_id)),
        valor: registro.valor,
        metodo_pago: registro.metodo_pago,
        fecha: registro.fecha,
        estado: registro.estado,
        referencia_pago: registro.referencia_pago ?? null,
      })),
    };
  }

  async cambiar_estado(id: string, entrada: unknown, contexto: ContextoSolicitud): Promise<Registro> {
    this.exigir_permiso(contexto, 'registrar_donaciones');
    const validacion = validar_datos(entrada, ESQUEMA_ESTADO_DONACION);
    if (!validacion.es_valido) throw new ErrorValidacion(validacion.errores);
    const donacion = await this.obtener_registro(id);
    const destino = String(validacion.datos.estado);
    const permitidos = TRANSICIONES_DONACION[String(donacion.estado)] ?? [];
    if (!permitidos.includes(destino)) {
      throw new ErrorAplicacion(
        'TRANSICION_INVALIDA',
        `La donación no puede pasar de "${obtener_etiqueta(String(donacion.estado))}" a "${obtener_etiqueta(destino)}".`,
      );
    }
    const actualizada = await this.definicion.repositorio.actualizar_si(donacion.id, [{ campo: 'estado', operador: 'igual', valor: donacion.estado }], {
      establecer: { estado: destino },
    });
    if (!actualizada) throw new ErrorConflicto('La donación cambió mientras se procesaba la solicitud.');
    // HU-048: confirmar suma la donación al fondo de su emergencia; anular una confirmada la retira.
    // Si el fondo no acepta el cambio, la donación vuelve a su estado anterior y se informa el motivo.
    if (this._fondos && (destino === 'confirmada' || donacion.estado === 'confirmada')) {
      try {
        if (destino === 'confirmada') await this._fondos.ingresar_donacion(actualizada, contexto);
        else await this._fondos.revertir_donacion(actualizada, contexto);
      } catch (error) {
        await this.definicion.repositorio.actualizar_si(donacion.id, [{ campo: 'estado', operador: 'igual', valor: destino }], {
          establecer: { estado: donacion.estado },
        });
        throw error;
      }
    }
    await this._historial.registrar('donaciones', donacion.id, String(donacion.estado), destino, contexto, (validacion.datos.observacion as string) ?? null);
    this.notificar_cambio_estado(donacion.id);
    return this.presentar(actualizada, contexto);
  }
}
