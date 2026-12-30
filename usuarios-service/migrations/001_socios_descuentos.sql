-- Descuento y saldo de socio por marca. Solo añade columnas; se puede ejecutar más de una vez.
ALTER TABLE user_brand_preferences ADD COLUMN IF NOT EXISTS descuento_cent_litro NUMERIC(4,1) NOT NULL DEFAULT 0;
ALTER TABLE user_brand_preferences ADD COLUMN IF NOT EXISTS saldo_pct NUMERIC(4,1) NOT NULL DEFAULT 0;
