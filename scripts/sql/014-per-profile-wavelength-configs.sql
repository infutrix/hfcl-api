-- Wavelengths are now set per cable profile in the admin dashboard (Cable Profile add/edit form);
-- the global "Wavelength" page is gone. Each `cable_profile_wavelength_configs` row owns its
-- wavelength (nm), gri (IOR), min/max attenuation and unit.
--
-- Rows saved before this change are linked to the global `cable_wavelengths` table through
-- `cable_wavelength_id`, and some left gri/limits empty, relying on the global row. This script:
--   1) copies any missing values from the linked global row into the profile row, then
--   2) unlinks the rows, so editing or deleting a global wavelength no longer changes a profile.
--
-- The `cable_wavelengths` table and the `cable_wavelength_id` column are kept (nothing is dropped).
-- Safe to re-run: step 1 only fills empty values, step 2 only touches rows that are still linked.
--
-- mysql -h ... -u ... -p hfcl_db < scripts/sql/014-per-profile-wavelength-configs.sql

START TRANSACTION;

-- 1) Backfill missing profile values from the linked global wavelength.
UPDATE `cable_profile_wavelength_configs` cpwc
INNER JOIN `cable_wavelengths` cw ON cw.id = cpwc.cable_wavelength_id
SET
  cpwc.wavelength = CASE WHEN cpwc.wavelength IS NULL OR cpwc.wavelength = 0 THEN cw.value ELSE cpwc.wavelength END,
  cpwc.gri = CASE WHEN cpwc.gri IS NULL OR cpwc.gri = 0 THEN cw.gri ELSE cpwc.gri END,
  cpwc.min_attenuation = COALESCE(cpwc.min_attenuation, cw.min_attenuation),
  cpwc.max_attenuation = COALESCE(cpwc.max_attenuation, cw.max_attenuation),
  cpwc.unit = CASE WHEN cpwc.unit IS NULL OR cpwc.unit = '' THEN cw.unit ELSE cpwc.unit END;

-- 2) Unlink from the global list; the profile row is now the only source of these values.
UPDATE `cable_profile_wavelength_configs`
SET `cable_wavelength_id` = NULL
WHERE `cable_wavelength_id` IS NOT NULL;

COMMIT;
