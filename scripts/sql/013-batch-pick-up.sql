-- A tester picks a batch up from the testing app dashboard. From then on only that tester can test
-- it, until an admin releases it. (When TypeORM synchronize is disabled.)
--
-- Each step checks information_schema first, so the script is safe to re-run.
--
-- mysql -h ... -u ... -p hfcl_db < scripts/sql/013-batch-pick-up.sql

DROP PROCEDURE IF EXISTS `hfcl_013_run`;
DELIMITER //
CREATE PROCEDURE `hfcl_013_run`(IN tbl VARCHAR(64), IN obj VARCHAR(64), IN kind VARCHAR(10), IN stmt TEXT)
BEGIN
  -- kind: 'column' runs stmt if the column is missing, 'index' if the index is missing,
  --       'fk' if the foreign key is missing.
  DECLARE found INT DEFAULT 0;
  IF kind = 'column' THEN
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
  IF found = 0 THEN
    SET @hfcl_013_sql = stmt;
    PREPARE s FROM @hfcl_013_sql;
    EXECUTE s;
    DEALLOCATE PREPARE s;
  END IF;
END //
DELIMITER ;

CALL hfcl_013_run('batches', 'assigned_to_id', 'column',
  'ALTER TABLE `batches` ADD COLUMN `assigned_to_id` int NULL');
CALL hfcl_013_run('batches', 'assigned_at', 'column',
  'ALTER TABLE `batches` ADD COLUMN `assigned_at` datetime NULL');
CALL hfcl_013_run('batches', 'IDX_5571c6bf6dbeb2848ec92490a0', 'index',
  'CREATE INDEX `IDX_5571c6bf6dbeb2848ec92490a0` ON `batches` (`assigned_to_id`)');
CALL hfcl_013_run('batches', 'FK_5571c6bf6dbeb2848ec92490a03', 'fk',
  'ALTER TABLE `batches` ADD CONSTRAINT `FK_5571c6bf6dbeb2848ec92490a03` FOREIGN KEY (`assigned_to_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE NO ACTION');

DROP PROCEDURE IF EXISTS `hfcl_013_run`;
