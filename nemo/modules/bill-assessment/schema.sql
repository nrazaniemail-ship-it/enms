-- Bill Assessment Module (PostgreSQL). Assumes tenant/site/unit/energy_carrier tables exist.
-- Dates: Gregorian stored; original Jalali string kept for audit. Money in IRR (Rial).

CREATE TABLE utility_account (
  id            bigserial PRIMARY KEY,
  tenant_id     bigint NOT NULL,
  site_id       bigint NOT NULL,
  carrier       text NOT NULL CHECK (carrier IN ('electricity','gas','water')),
  issuer        text,                 -- distribution company / gas company / water authority
  subscriber_id text NOT NULL,        -- sensitive: encrypt at rest
  bill_id_code  text,                 -- bill identifier/payment code if present
  tariff_group  text,
  contract_demand_kw numeric(12,2),   -- electricity only
  meter_serial  text,
  UNIQUE (tenant_id, carrier, subscriber_id)
);

CREATE TABLE bill_document (
  id            bigserial PRIMARY KEY,
  tenant_id     bigint NOT NULL,
  account_id    bigint REFERENCES utility_account(id),
  file_sha256   text NOT NULL,        -- idempotent upload
  storage_uri   text NOT NULL,
  source_type   text NOT NULL CHECK (source_type IN ('pdf_text','pdf_scan','photo','portal_export','manual')),
  template_id   text,                 -- detected issuer/layout template
  ocr_engine    text, ocr_version text,
  status        text NOT NULL DEFAULT 'uploaded'
                CHECK (status IN ('uploaded','extracted','needs_review','approved','rejected')),
  uploaded_by   bigint, uploaded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, file_sha256)
);

CREATE TABLE bill (
  id               bigserial PRIMARY KEY,
  tenant_id        bigint NOT NULL,
  document_id      bigint NOT NULL REFERENCES bill_document(id),
  account_id       bigint NOT NULL REFERENCES utility_account(id),
  period_start     date NOT NULL,
  period_end       date NOT NULL,
  period_start_jalali text, period_end_jalali text,
  billing_days     int GENERATED ALWAYS AS (period_end - period_start + 1) STORED,
  reading_type     text CHECK (reading_type IN ('actual','estimated','unknown')),
  consumption_qty  numeric(18,4),     -- native unit below
  consumption_unit text,              -- kWh | m3 (gas, state reference conditions) | m3 (water)
  subtotal_irr     numeric(20,0),
  tax_irr          numeric(20,0),
  penalty_irr      numeric(20,0),
  arrears_irr      numeric(20,0),
  total_irr        numeric(20,0) NOT NULL,
  approved_by      bigint, approved_at timestamptz,
  model_version    text NOT NULL      -- extraction+validation version for traceability
);

-- One row per bill line: TOU energy, demand, reactive, PF penalty, tier, fixed fee, tax...
CREATE TABLE bill_line (
  id          bigserial PRIMARY KEY,
  tenant_id   bigint NOT NULL,
  bill_id     bigint NOT NULL REFERENCES bill(id) ON DELETE CASCADE,
  line_code   text NOT NULL,          -- e.g. ENERGY_PEAK, ENERGY_MID, ENERGY_LOW, DEMAND, REACTIVE, PF_ADJ, TIER_1, FIXED, TAX
  quantity    numeric(18,4), unit text,
  unit_price_irr numeric(18,4),
  amount_irr  numeric(20,0),
  reading_prev numeric(18,4), reading_curr numeric(18,4), multiplier numeric(12,4)
);

-- Field-level OCR provenance enabling the human review UI (image overlay)
CREATE TABLE bill_extracted_field (
  id          bigserial PRIMARY KEY,
  tenant_id   bigint NOT NULL,
  document_id bigint NOT NULL REFERENCES bill_document(id) ON DELETE CASCADE,
  field_name  text NOT NULL,
  raw_text    text, parsed_value text,
  confidence  numeric(4,3),           -- 0..1
  page int, bbox jsonb,               -- [x0,y0,x1,y1] normalized
  corrected_value text, corrected_by bigint, corrected_at timestamptz
);

-- Arithmetic/consistency checks (trust before beauty)
CREATE TABLE bill_validation_result (
  id        bigserial PRIMARY KEY,
  tenant_id bigint NOT NULL,
  bill_id   bigint NOT NULL REFERENCES bill(id) ON DELETE CASCADE,
  rule_code text NOT NULL,            -- LINES_SUM_EQ_TOTAL, READING_DIFF_EQ_QTY, QTY_X_PRICE_EQ_AMOUNT, PERIOD_DAYS_SANE, TOU_SUM_EQ_QTY
  passed    boolean NOT NULL,
  expected  numeric(20,4), actual numeric(20,4), tolerance numeric(10,4),
  severity  text CHECK (severity IN ('info','warn','block'))
);

CREATE TABLE bill_recommendation (
  id            bigserial PRIMARY KEY,
  tenant_id     bigint NOT NULL,
  bill_id       bigint REFERENCES bill(id),
  account_id    bigint REFERENCES utility_account(id),
  rule_code     text NOT NULL,        -- PF_PENALTY, DEMAND_OVER_CONTRACT, PEAK_SHARE_HIGH, ESTIMATED_READING, USAGE_SPIKE, TARIFF_TIER...
  title text NOT NULL, rationale text NOT NULL,
  est_saving_irr_month numeric(20,0),
  confidence    text CHECK (confidence IN ('low','medium','high')),
  assumptions   jsonb NOT NULL,       -- tariff version, FX rate, inputs: never hidden
  tariff_version text,
  status        text NOT NULL DEFAULT 'proposed'
                CHECK (status IN ('proposed','accepted','dismissed','implemented','verified')),
  action_id     bigint                -- link to action register (value ledger)
);

CREATE INDEX ON bill (tenant_id, account_id, period_start);
CREATE INDEX ON bill_line (tenant_id, bill_id);
