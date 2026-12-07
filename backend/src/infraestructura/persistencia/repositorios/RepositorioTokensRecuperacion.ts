import type { IRepositorioTokensRecuperacion, ResultadoVerificacionCodigo } from '../../../dominio/contratos/autenticacion';
import { candidatos_identificador, identificador_para_guardar } from '../identificadores';
import { ModeloTokenRecuperacion } from '../modelos/modelos';

/** Sólo se guarda el hash SHA-256 del código y su vencimiento; el código en claro viaja únicamente en el correo. */
export class RepositorioTokensRecuperacion implements IRepositorioTokensRecuperacion {
  async guardar(usuario_id: string, token_hash: string, vence_en: Date): Promise<void> {
    await ModeloTokenRecuperacion.create({
      usuarioId: identificador_para_guardar(usuario_id),
      tokenHash: token_hash,
      venceEn: vence_en,
      usadoEn: null,
      intentosFallidos: 0,
    });
  }

  async verificar(usuario_id: string, token_hash: string, ahora: Date, intentos_maximos: number): Promise<ResultadoVerificacionCodigo> {
    const filtro_usuario = { usuarioId: { $in: candidatos_identificador(usuario_id) }, usadoEn: null };
    const vigente = await ModeloTokenRecuperacion.findOne(filtro_usuario).sort({ venceEn: -1 }).lean<Record<string, unknown>>();
    if (!vigente) return 'sin_codigo';
    if (!(vigente.venceEn instanceof Date) || vigente.venceEn <= ahora) return 'vencido';

    if (vigente.tokenHash !== token_hash) {
      const intentos = Number(vigente.intentosFallidos ?? 0) + 1;
      await ModeloTokenRecuperacion.updateOne(
        { _id: vigente._id },
        { $set: { intentosFallidos: intentos, ...(intentos >= intentos_maximos ? { usadoEn: ahora } : {}) } },
      );
      return 'incorrecto';
    }

    // Operación atómica: dos solicitudes simultáneas con el mismo código no pueden usarlo ambas.
    const consumido = await ModeloTokenRecuperacion.findOneAndUpdate({ _id: vigente._id, usadoEn: null }, { $set: { usadoEn: ahora } }, { new: true });
    return consumido ? 'valido' : 'incorrecto';
  }

  async invalidar_de_usuario(usuario_id: string): Promise<void> {
    await ModeloTokenRecuperacion.updateMany(
      { usuarioId: { $in: candidatos_identificador(usuario_id) }, usadoEn: null },
      { $set: { usadoEn: new Date() } },
    );
  }
}
