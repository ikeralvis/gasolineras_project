-- Crear tabla de usuarios
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_admin BOOLEAN DEFAULT FALSE,
    combustible_favorito VARCHAR(50) DEFAULT 'Precio Gasolina 95 E5',
    modelo_coche VARCHAR(255),
    tipo_combustible_coche VARCHAR(20),
    google_id VARCHAR(255) UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Migraciones para despliegues existentes en cloud
ALTER TABLE users ADD COLUMN IF NOT EXISTS modelo_coche VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS tipo_combustible_coche VARCHAR(20);

-- Crear tabla de favoritos
CREATE TABLE IF NOT EXISTS user_favorites (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ideess VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, ideess)
);

-- Crear índices
CREATE INDEX IF NOT EXISTS idx_user_favorites_user_id ON user_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- Marcas favoritas del usuario (para destacar sus gasolineras preferidas y marcar si es socio/tiene descuento)
CREATE TABLE IF NOT EXISTS user_brand_preferences (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    marca VARCHAR(50) NOT NULL,
    es_socio BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, marca)
);

CREATE INDEX IF NOT EXISTS idx_user_brand_preferences_user_id ON user_brand_preferences(user_id);

-- Descuento y saldo de socio por marca (ver migrations/001_socios_descuentos.sql)
ALTER TABLE user_brand_preferences ADD COLUMN IF NOT EXISTS descuento_cent_litro NUMERIC(4,1) NOT NULL DEFAULT 0;
ALTER TABLE user_brand_preferences ADD COLUMN IF NOT EXISTS saldo_pct NUMERIC(4,1) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS user_vehicle (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    deposito_litros NUMERIC(5,1) CHECK (deposito_litros BETWEEN 5 AND 200),
    consumo_l100 NUMERIC(4,1) CHECK (consumo_l100 BETWEEN 1 AND 40),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS refuels (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    fecha DATE NOT NULL,
    combustible VARCHAR(12) NOT NULL CHECK (combustible IN ('g95', 'g98', 'diesel', 'dieselPlus')),
    litros NUMERIC(6,2) NOT NULL CHECK (litros > 0),
    precio_litro NUMERIC(5,3) NOT NULL CHECK (precio_litro > 0),
    km INTEGER CHECK (km >= 0),
    lleno BOOLEAN NOT NULL DEFAULT TRUE,
    ideess VARCHAR(50),
    estacion VARCHAR(120),
    mediana_zona NUMERIC(5,3),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_refuels_user_fecha ON refuels (user_id, fecha DESC);
