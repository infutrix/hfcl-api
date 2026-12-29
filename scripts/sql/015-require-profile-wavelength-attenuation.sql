-- Min and max attenuation are now required on every cable profile wavelength
-- (admin Cable Profile form and the API both reject a row without them).
-- This script makes `cable_profile_wavelength_configs.min_attenuation` and `max_attenuation` NOT NULL.
--
-- Run it after 014. Not needed on a database built from initial-setup.sql (it already has this).
--
-- Steps:
--   1) Fills empty limits from the legacy global `cable_wavelengths` row with the same nm value
--      (the standard limits that wavelength used before limits moved onto each profile).
--   2) Lists the profile wavelengths that are still empty. If this returns rows, step 3 fails and
--      nothing is changed: set those limits in the admin dashboard (Cable Profile > Edit), then run
--      this script again.
--   3) Makes both columns NOT NULL.
--
-- Safe to re-run: step 1 only fills empty values, and step 3 does nothing new once applied.
--
-- mysql -h ... -u ... -p hfcl_db < scripts/sql/015-require-profile-wavelength-attenuation.sql

-- 1) Backfill empty limits from the global wavelength with the same nm value.
UPDATE `cable_profile_wavelength_configs` cpwc
INNER JOIN `cable_wavelengths` cw ON cw.value = cpwc.wavelength
SET
  cpwc.min_attenuation = COALESCE(cpwc.min_attenuation, cw.min_attenuation),
  cpwc.max_attenuation = COALESCE(cpwc.max_attenuation, cw.max_attenuation)
WHERE cpwc.min_attenuation IS NULL OR cpwc.max_attenuation IS NULL;

-- 2) Anything still empty must be filled in by hand before step 3 can succeed.
SELECT
  cp.id AS cable_profile_id,
  cp.name AS cable_profile_name,
  cpwc.id AS wavelength_config_id,
  cpwc.wavelength AS wavelength_nm,
  cpwc.min_attenuation,
  cpwc.max_attenuation
FROM `cable_profile_wavelength_configs` cpwc
LEFT JOIN `cable_profiles` cp ON cp.id = cpwc.cable_profile_id
WHERE cpwc.min_attenuation IS NULL OR cpwc.max_attenuation IS NULL
ORDER BY cp.id, cpwc.wavelength;

-- 3) Require both limits. Fails (and changes nothing) while any row above is still empty.
ALTER TABLE `cable_profile_wavelength_configs`
  MODIFY `min_attenuation` decimal(5,3) NOT NULL COMMENT 'Required: minimum attenuation in dB/km',
  MODIFY `max_attenuation` decimal(5,3) NOT NULL COMMENT 'Required: maximum attenuation in dB/km, not below min_attenuation';
