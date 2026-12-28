-- Batches carry their whole testing configuration (SFG stage, cable type, cable profile, fiber type,
-- customer), set by an admin. The batch number is the drum number, so drum_number is dropped from
-- batches and batch_cable_profiles. Batches are soft-deleted and record who created / changed them.
-- (When TypeORM synchronize is disabled.)
--
-- Each step checks information_schema first, so the script is safe to re-run and works whether or
-- not an older schema still has batches.cable_type_id / cable_profile_id.
--
-- WARNING: dropping drum_number deletes the stored drum numbers. Back up first if you need them:
--   mysqldump -u ... -p hfcl_db batches batch_cable_profiles > before-012.sql
--
-- mysql -h ... -u ... -p hfcl_db < scripts/sql/012-batch-preset-config-and-drop-drum-number.sql

DROP PROCEDURE IF EXISTS `hfcl_012_run`;
DELIMITER //
CREATE PROCEDURE `hfcl_012_run`(IN tbl VARCHAR(64), IN obj VARCHAR(64), IN kind VARCHAR(10), IN stmt TEXT)
BEGIN
  -- kind: 'column' runs stmt if the column is missing, 'dropcol' if it exists,
  --       'index' if the index is missing, 'fk' if the foreign key is missing.
  DECLARE found INT DEFAULT 0;
  IF kind IN ('column', 'dropcol') THEN
    SELECT COUNT(*) INTO found FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = obj;
  ELSEIF kind = 'index' THEN
    SELECT COUNT(*) INTO found FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND INDEX_NAME = obj;
  ELSEIF kind = 'fk' THEN
    SELECT COUNT(*) INTO found FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND CONSTRAINT_NAME = obj
        AND CONSTRAINT_TYPE = 'FOREIGN KEY';
  END IF;
  IF (kind = 'dropcol' AND found > 0) OR (kind <> 'dropcol' AND found = 0) THEN
    SET @hfcl_012_sql = stmt;
    PREPARE s FROM @hfcl_012_sql;
    EXECUTE s;
    DEALLOCATE PREPARE s;
  END IF;
END //
DELIMITER ;

-- batches: preset configuration, soft delete, audit users
CALL hfcl_012_run('batches', 'sfg_stage_id', 'column', 'ALTER TABLE `batches` ADD COLUMN `sfg_stage_id` int DEFAULT NULL');
CALL hfcl_012_run('batches', 'cable_type_id', 'column', 'ALTER TABLE `batches` ADD COLUMN `cable_type_id` int DEFAULT NULL');
CALL hfcl_012_run('batches', 'cable_profile_id', 'column', 'ALTER TABLE `batches` ADD COLUMN `cable_profile_id` int DEFAULT NULL');
CALL hfcl_012_run('batches', 'deleted', 'column', 'ALTER TABLE `batches` ADD COLUMN `deleted` tinyint NOT NULL DEFAULT 0');
CALL hfcl_012_run('batches', 'created_by_id', 'column', 'ALTER TABLE `batches` ADD COLUMN `created_by_id` int DEFAULT NULL');
CALL hfcl_012_run('batches', 'modified_by_id', 'column', 'ALTER TABLE `batches` ADD COLUMN `modified_by_id` int DEFAULT NULL');

-- Index and constraint names are the ones TypeORM generates, so synchronize sees no difference.
CALL hfcl_012_run('batches', 'IDX_ed81055bcbf16bcbf270a52bf0', 'index', 'ALTER TABLE `batches` ADD KEY `IDX_ed81055bcbf16bcbf270a52bf0` (`sfg_stage_id`)');
CALL hfcl_012_run('batches', 'IDX_75f258a2c5185517c8ba4a1454', 'index', 'ALTER TABLE `batches` ADD KEY `IDX_75f258a2c5185517c8ba4a1454` (`cable_type_id`)');
CALL hfcl_012_run('batches', 'IDX_ce1490758a54be59d38ebf2ba0', 'index', 'ALTER TABLE `batches` ADD KEY `IDX_ce1490758a54be59d38ebf2ba0` (`cable_profile_id`)');
CALL hfcl_012_run('batches', 'IDX_f974a4ff77f041c9be43ff026b', 'index', 'ALTER TABLE `batches` ADD KEY `IDX_f974a4ff77f041c9be43ff026b` (`created_by_id`)');
CALL hfcl_012_run('batches', 'IDX_29906ac7d3e9d17e65e5ee99a5', 'index', 'ALTER TABLE `batches` ADD KEY `IDX_29906ac7d3e9d17e65e5ee99a5` (`modified_by_id`)');

CALL hfcl_012_run('batches', 'FK_ed81055bcbf16bcbf270a52bf02', 'fk', 'ALTER TABLE `batches` ADD CONSTRAINT `FK_ed81055bcbf16bcbf270a52bf02` FOREIGN KEY (`sfg_stage_id`) REFERENCES `sfg_stages` (`id`) ON DELETE SET NULL');
CALL hfcl_012_run('batches', 'FK_75f258a2c5185517c8ba4a14549', 'fk', 'ALTER TABLE `batches` ADD CONSTRAINT `FK_75f258a2c5185517c8ba4a14549` FOREIGN KEY (`cable_type_id`) REFERENCES `cable_types` (`id`) ON DELETE SET NULL');
CALL hfcl_012_run('batches', 'FK_ce1490758a54be59d38ebf2ba0c', 'fk', 'ALTER TABLE `batches` ADD CONSTRAINT `FK_ce1490758a54be59d38ebf2ba0c` FOREIGN KEY (`cable_profile_id`) REFERENCES `cable_profiles` (`id`) ON DELETE SET NULL');
CALL hfcl_012_run('batches', 'FK_f974a4ff77f041c9be43ff026b4', 'fk', 'ALTER TABLE `batches` ADD CONSTRAINT `FK_f974a4ff77f041c9be43ff026b4` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL');
CALL hfcl_012_run('batches', 'FK_29906ac7d3e9d17e65e5ee99a54', 'fk', 'ALTER TABLE `batches` ADD CONSTRAINT `FK_29906ac7d3e9d17e65e5ee99a54` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL');

-- The batch number is the drum number.
CALL hfcl_012_run('batches', 'drum_number', 'dropcol', 'ALTER TABLE `batches` DROP COLUMN `drum_number`');
CALL hfcl_012_run('batch_cable_profiles', 'drum_number', 'dropcol', 'ALTER TABLE `batch_cable_profiles` DROP COLUMN `drum_number`');

DROP PROCEDURE IF EXISTS `hfcl_012_run`;
