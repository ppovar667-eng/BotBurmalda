ALTER TABLE telegram_admin_access
  DROP CONSTRAINT IF EXISTS telegram_admin_access_pocket_option_id_check;

ALTER TABLE telegram_admin_access
  ADD CONSTRAINT telegram_admin_access_pocket_option_id_check
  CHECK (
    pocket_option_id IN (
      '113510708',
      '92535291',
      '984367891',
      '987651256'
    )
  );
