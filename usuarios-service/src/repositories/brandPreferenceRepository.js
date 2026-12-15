export class BrandPreferenceRepository {
  constructor(pg) {
    this.pg = pg;
  }

  // descuentoCentLitro y saldoPct son opcionales: si no llegan se conservan los valores guardados.
  async upsert(userId, marca, esSocio, { descuentoCentLitro = null, saldoPct = null } = {}) {
    const query = `
      INSERT INTO user_brand_preferences (user_id, marca, es_socio, descuento_cent_litro, saldo_pct)
      VALUES ($1, $2, $3, COALESCE($4::numeric, 0), COALESCE($5::numeric, 0))
      ON CONFLICT (user_id, marca) DO UPDATE SET
        es_socio = EXCLUDED.es_socio,
        descuento_cent_litro = COALESCE($4::numeric, user_brand_preferences.descuento_cent_litro),
        saldo_pct = COALESCE($5::numeric, user_brand_preferences.saldo_pct)
      RETURNING marca, es_socio, descuento_cent_litro::float AS descuento_cent_litro, saldo_pct::float AS saldo_pct, created_at;
    `;
    const result = await this.pg.query(query, [userId, marca, esSocio, descuentoCentLitro, saldoPct]);
    return result.rows[0];
  }

  async listByUser(userId) {
    const result = await this.pg.query(
      'SELECT marca, es_socio, descuento_cent_litro::float AS descuento_cent_litro, saldo_pct::float AS saldo_pct, created_at FROM user_brand_preferences WHERE user_id = $1 ORDER BY created_at ASC;',
      [userId]
    );
    return result.rows;
  }

  async delete(userId, marca) {
    const result = await this.pg.query(
      'DELETE FROM user_brand_preferences WHERE user_id = $1 AND marca = $2 RETURNING marca;',
      [userId, marca]
    );
    return result.rowCount > 0;
  }
}
