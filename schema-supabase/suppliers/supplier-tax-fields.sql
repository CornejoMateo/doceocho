------- Supplier tax fields ------

ALTER TABLE public.suppliers
  ADD COLUMN IF NOT EXISTS vat_condition text null,
  ADD COLUMN IF NOT EXISTS gross_income_number text null;

ALTER TABLE public.suppliers DROP CONSTRAINT IF EXISTS suppliers_vat_condition_length_check;
ALTER TABLE public.suppliers ADD CONSTRAINT suppliers_vat_condition_length_check
  CHECK (vat_condition is null or char_length(vat_condition) <= 200);

ALTER TABLE public.suppliers DROP CONSTRAINT IF EXISTS suppliers_gross_income_number_length_check;
ALTER TABLE public.suppliers ADD CONSTRAINT suppliers_gross_income_number_length_check
  CHECK (gross_income_number is null or char_length(gross_income_number) <= 200);

DROP FUNCTION IF EXISTS public.save_supplier_with_locations(
  bigint, text, text, text, text, text, text, integer, text, boolean, jsonb
);

CREATE OR REPLACE FUNCTION public.save_supplier_with_locations(
  p_id bigint,
  p_name text,
  p_business_name text,
  p_tax_id text,
  p_vat_condition text,
  p_gross_income_number text,
  p_whatsapp text,
  p_email text,
  p_category text,
  p_payment_terms_days integer,
  p_notes text,
  p_is_active boolean,
  p_locations jsonb
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id bigint;
BEGIN
  IF p_id IS NULL THEN
    INSERT INTO public.suppliers (
      name, business_name, tax_id, vat_condition, gross_income_number, whatsapp, email,
      category, payment_terms_days, notes, is_active
    )
    VALUES (
      p_name, p_business_name, p_tax_id, p_vat_condition, p_gross_income_number, p_whatsapp,
      p_email, p_category, p_payment_terms_days, p_notes, COALESCE(p_is_active, true)
    )
    RETURNING id INTO v_id;
  ELSE
    -- is_active is deliberately not touched here: toggling active/inactive has its own path.
    UPDATE public.suppliers SET
      name = p_name,
      business_name = p_business_name,
      tax_id = p_tax_id,
      vat_condition = p_vat_condition,
      gross_income_number = p_gross_income_number,
      whatsapp = p_whatsapp,
      email = p_email,
      category = p_category,
      payment_terms_days = p_payment_terms_days,
      notes = p_notes
    WHERE id = p_id
    RETURNING id INTO v_id;

    IF v_id IS NULL THEN
      RAISE EXCEPTION 'No se pudo actualizar el proveedor (no existe o no tenés permisos)';
    END IF;

    DELETE FROM public.supplier_locations WHERE supplier_id = v_id;
  END IF;

  INSERT INTO public.supplier_locations (supplier_id, name, address, locality, province)
  SELECT v_id, x.name, x.address, x.locality, x.province
  FROM jsonb_to_recordset(p_locations) AS x(name text, address text, locality text, province text);

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_supplier_with_locations(
  bigint, text, text, text, text, text, text, text, text, integer, text, boolean, jsonb
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_supplier_with_locations(
  bigint, text, text, text, text, text, text, text, text, integer, text, boolean, jsonb
) TO authenticated;
