const MAX_MARCA_LENGTH = 50;
const MAX_DESCUENTO = 30;

/** undefined/null -> null (conservar); número entre 0 y 30 -> número; otra cosa -> NaN (inválido). */
function parseAmount(value) {
  if (value === undefined || value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= MAX_DESCUENTO ? Math.round(n * 10) / 10 : Number.NaN;
}

export class BrandPreferenceService {
  constructor({ brandPreferenceRepository }) {
    this.brandPreferenceRepository = brandPreferenceRepository;
  }

  async setBrandPreference(userId, marca, esSocio, extras = {}) {
    const normalized = String(marca || '').trim();
    if (!normalized) {
      return { ok: false, statusCode: 400, error: 'marca es requerida' };
    }
    if (normalized.length > MAX_MARCA_LENGTH) {
      return { ok: false, statusCode: 400, error: `marca supera ${MAX_MARCA_LENGTH} caracteres` };
    }

    const descuentoCentLitro = parseAmount(extras.descuentoCentLitro);
    const saldoPct = parseAmount(extras.saldoPct);
    if (Number.isNaN(descuentoCentLitro) || Number.isNaN(saldoPct)) {
      return { ok: false, statusCode: 400, error: `descuento y saldo deben estar entre 0 y ${MAX_DESCUENTO}` };
    }

    const row = await this.brandPreferenceRepository.upsert(userId, normalized, Boolean(esSocio), { descuentoCentLitro, saldoPct });
    return { ok: true, statusCode: 200, data: row };
  }

  async listBrandPreferences(userId) {
    const rows = await this.brandPreferenceRepository.listByUser(userId);
    return { ok: true, statusCode: 200, data: rows };
  }

  async deleteBrandPreference(userId, marca) {
    const removed = await this.brandPreferenceRepository.delete(userId, marca);
    if (!removed) {
      return { ok: false, statusCode: 404, error: 'Marca favorita no encontrada.' };
    }
    return { ok: true, statusCode: 204, data: null };
  }
}
