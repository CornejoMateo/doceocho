create table public.company_settings (
  id smallint primary key default 1 check (id = 1),
  business_name text null,
  tax_id text null,
  vat_condition text null,
  gross_income_number text null,
  address text null,
  locality text null,
  phone text null,
  updated_at timestamp with time zone not null default now(),
  constraint company_settings_business_name_length_check check (business_name is null or char_length(business_name) <= 200),
  constraint company_settings_tax_id_length_check check (tax_id is null or char_length(tax_id) <= 200),
  constraint company_settings_vat_condition_length_check check (vat_condition is null or char_length(vat_condition) <= 200),
  constraint company_settings_gross_income_number_length_check check (gross_income_number is null or char_length(gross_income_number) <= 200),
  constraint company_settings_address_length_check check (address is null or char_length(address) <= 200),
  constraint company_settings_locality_length_check check (locality is null or char_length(locality) <= 200),
  constraint company_settings_phone_length_check check (phone is null or char_length(phone) <= 200)
) TABLESPACE pg_default;

ALTER TABLE public.company_settings ADD COLUMN IF NOT EXISTS email text null;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'company_settings_email_length_check'
  ) THEN
    ALTER TABLE public.company_settings
      ADD CONSTRAINT company_settings_email_length_check CHECK (email IS NULL OR char_length(email) <= 200);
  END IF;
END $$;

------ RLS ------

ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public select company_settings" ON public.company_settings;
CREATE POLICY "Public select company_settings"
ON public.company_settings
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Public insert company_settings" ON public.company_settings;
CREATE POLICY "Public insert company_settings"
ON public.company_settings
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.uid_user = auth.uid()
            AND public.is_admin_role(u.role)
    )
);

DROP POLICY IF EXISTS "Public update company_settings" ON public.company_settings;
CREATE POLICY "Public update company_settings"
ON public.company_settings
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.uid_user = auth.uid()
            AND public.is_admin_role(u.role)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.uid_user = auth.uid()
            AND public.is_admin_role(u.role)
    )
);
