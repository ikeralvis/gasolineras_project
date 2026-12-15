export class UserRepository {
  constructor(pg) {
    this.pg = pg;
  }

  async create({ nombre, email, passwordHash, modeloCoche, tipoCombustibleCoche, combustibleFavorito }) {
    const query = `
      INSERT INTO users (nombre, email, password_hash, modelo_coche, tipo_combustible_coche, combustible_favorito)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, nombre, email, modelo_coche, tipo_combustible_coche, combustible_favorito;
    `;
    const result = await this.pg.query(query, [
      nombre,
      email,
      passwordHash,
      modeloCoche,
      tipoCombustibleCoche,
      combustibleFavorito,
    ]);
    return result.rows[0] || null;
  }

  async findByEmail(email) {
    const result = await this.pg.query(
      'SELECT id, nombre, email, password_hash, is_admin, google_id FROM users WHERE email = $1;',
      [email]
    );
    return result.rows[0] || null;
  }

  async findById(id) {
    const result = await this.pg.query(
      'SELECT id, nombre, email, is_admin, combustible_favorito, modelo_coche, tipo_combustible_coche FROM users WHERE id = $1;',
      [id]
    );
    return result.rows[0] || null;
  }

  async emailInUseByOtherUser(email, userId) {
    const result = await this.pg.query('SELECT id FROM users WHERE email = $1 AND id != $2;', [email, userId]);
    return result.rows.length > 0;
  }

  async updateById(userId, updates) {
    const COLUMNS = {
      NAME: 'nombre',
      EMAIL: 'email',
      PASS_COL: 'password_hash',
      FUEL_PREFERENCE: 'combustible_favorito',
      CAR_MODEL: 'modelo_coche',
      CAR_FUEL_TYPE: 'tipo_combustible_coche',
    };

    const allowed = {
      nombre: COLUMNS.NAME,
      email: COLUMNS.EMAIL,
      password_hash: COLUMNS.PASS_COL,
      combustible_favorito: COLUMNS.FUEL_PREFERENCE,
      modelo_coche: COLUMNS.CAR_MODEL,
      tipo_combustible_coche: COLUMNS.CAR_FUEL_TYPE,
    };

    const setClauses = [];
    const values = [];
    let idx = 1;

    for (const [key, value] of Object.entries(updates)) {
      if (!(key in allowed)) continue;
      setClauses.push(`${allowed[key]} = $${idx++}`);
      values.push(value);
    }

    if (setClauses.length === 0) {
      return null;
    }

    values.push(userId);
    const query = `
      UPDATE users
      SET ${setClauses.join(', ')}
      WHERE id = $${idx}
      RETURNING id, nombre, email, combustible_favorito, modelo_coche, tipo_combustible_coche;
    `;

    const result = await this.pg.query(query, values);
    return result.rows[0] || null;
  }

  async deleteById(userId) {
    const result = await this.pg.query('DELETE FROM users WHERE id = $1 RETURNING id;', [userId]);
    return result.rowCount > 0;
  }

  /** Estado actual del permiso de admin, leído de la base de datos y no del token. */
  async findAdminState(userId) {
    const result = await this.pg.query('SELECT id, email, is_admin FROM users WHERE id = $1;', [userId]);
    return result.rows[0] || null;
  }

  async adminOverview() {
    const [totals, signups, brands, recent] = await Promise.all([
      this.pg.query(`
        SELECT
          (SELECT count(*) FROM users)::int AS users_total,
          (SELECT count(*) FROM users WHERE created_at > now() - interval '7 days')::int AS users_7d,
          (SELECT count(*) FROM users WHERE created_at > now() - interval '30 days')::int AS users_30d,
          (SELECT count(*) FROM users WHERE google_id IS NOT NULL)::int AS users_google,
          (SELECT count(*) FROM users WHERE is_admin)::int AS admins,
          (SELECT count(*) FROM user_favorites)::int AS favorites,
          (SELECT count(*) FROM user_brand_preferences)::int AS brand_prefs,
          (SELECT count(*) FROM user_brand_preferences WHERE es_socio)::int AS partners;
      `),
      this.pg.query(`
        SELECT to_char(d::date, 'YYYY-MM-DD') AS day, count(u.id)::int AS count
        FROM generate_series(current_date - 13, current_date, interval '1 day') AS d
        LEFT JOIN users u ON u.created_at::date = d::date
        GROUP BY d ORDER BY d;
      `),
      this.pg.query(`
        SELECT marca, count(*)::int AS users, count(*) FILTER (WHERE es_socio)::int AS partners
        FROM user_brand_preferences GROUP BY marca ORDER BY users DESC LIMIT 10;
      `),
      this.pg.query('SELECT id, nombre, email, is_admin, created_at FROM users ORDER BY id DESC LIMIT 10;'),
    ]);
    return {
      totals: totals.rows[0],
      signups: signups.rows,
      brands: brands.rows,
      recent: recent.rows,
    };
  }

  async listUsers() {
    const result = await this.pg.query('SELECT id, nombre, email, is_admin FROM users ORDER BY id ASC;');
    return result.rows;
  }

  async setGoogleId(userId, googleId) {
    await this.pg.query('UPDATE users SET google_id = $1 WHERE id = $2;', [googleId, userId]);
  }

  async createGoogleUser({ nombre, email, passwordHash, googleId }) {
    const query = `
      INSERT INTO users (nombre, email, password_hash, google_id)
      VALUES ($1, $2, $3, $4)
      RETURNING id, nombre, email, is_admin;
    `;
    const result = await this.pg.query(query, [nombre, email, passwordHash, googleId]);
    return result.rows[0] || null;
  }
}
