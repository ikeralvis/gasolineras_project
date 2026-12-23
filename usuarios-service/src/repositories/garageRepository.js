const VEHICLE_COLUMNS = 'deposito_litros::float AS deposito_litros, consumo_l100::float AS consumo_l100';
const REFUEL_COLUMNS = `id, to_char(fecha, 'YYYY-MM-DD') AS fecha, combustible, litros::float AS litros,
  precio_litro::float AS precio_litro, km, lleno, ideess, estacion, mediana_zona::float AS mediana_zona`;

/** Vehículo y repostajes. Todas las consultas van acotadas por user_id. */
export class GarageRepository {
  constructor(pg) {
    this.pg = pg;
  }

  async getVehicle(userId) {
    const result = await this.pg.query(`SELECT ${VEHICLE_COLUMNS} FROM user_vehicle WHERE user_id = $1;`, [userId]);
    return result.rows[0] ?? { deposito_litros: null, consumo_l100: null };
  }

  async saveVehicle(userId, { deposito_litros = null, consumo_l100 = null }) {
    const result = await this.pg.query(
      `INSERT INTO user_vehicle (user_id, deposito_litros, consumo_l100) VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET
         deposito_litros = EXCLUDED.deposito_litros, consumo_l100 = EXCLUDED.consumo_l100, updated_at = CURRENT_TIMESTAMP
       RETURNING ${VEHICLE_COLUMNS};`,
      [userId, deposito_litros, consumo_l100],
    );
    return result.rows[0];
  }

  async listRefuels(userId) {
    const result = await this.pg.query(
      `SELECT ${REFUEL_COLUMNS} FROM refuels WHERE user_id = $1 ORDER BY fecha DESC, id DESC LIMIT 2000;`,
      [userId],
    );
    return result.rows;
  }

  async addRefuel(userId, refuel) {
    const result = await this.pg.query(
      `INSERT INTO refuels (user_id, fecha, combustible, litros, precio_litro, km, lleno, ideess, estacion, mediana_zona)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${REFUEL_COLUMNS};`,
      [
        userId, refuel.fecha, refuel.combustible, refuel.litros, refuel.precio_litro, refuel.km ?? null,
        refuel.lleno ?? true, refuel.ideess ?? null, refuel.estacion ?? null, refuel.mediana_zona ?? null,
      ],
    );
    return result.rows[0];
  }

  async deleteRefuel(userId, id) {
    const result = await this.pg.query('DELETE FROM refuels WHERE id = $1 AND user_id = $2;', [id, userId]);
    return result.rowCount > 0;
  }
}
