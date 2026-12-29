-- Fiber types become a shared list in the database instead of a fixed list in the QA and admin apps.
-- QA testers can add a new fiber type from the QA dashboard (Batch Details > Fiber Type), and a type
-- an admin types by hand on a batch is added too. Batches still store the name in `batches.fiber_type`.
--
-- Run it after 015. Not needed on a database built from initial-setup.sql (it already has this).
--
-- Steps:
--   1) Creates `fiber_types`.
--   2) Adds the standard list from HFCL's "Fiber Type" sheet (Single Mode, then Multi Mode).
--   3) Adds any other fiber type already saved on a batch, under "Other", so nothing in use is missing.
--
-- Safe to re-run: the table is only created if missing and names already present are skipped.
--
-- mysql -h ... -u ... -p hfcl_db < scripts/sql/016-create-fiber-types.sql

-- 1) The table.
CREATE TABLE IF NOT EXISTS `fiber_types` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `category` varchar(50) NOT NULL DEFAULT 'Other',
  `sort_order` int NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `created_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_f0551b1e05c9b28cc671bfbf21` (`name`),
  KEY `IDX_f098f741c9ed481eaf19006aa6` (`created_by_id`),
  CONSTRAINT `FK_f098f741c9ed481eaf19006aa61` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2) The standard list.
INSERT IGNORE INTO `fiber_types` (`name`, `category`, `sort_order`) VALUES
  ('G.657A1', 'Single Mode', 1),
  ('G.657A1 200', 'Single Mode', 2),
  ('G.657A1 250', 'Single Mode', 3),
  ('G.657A1 190', 'Single Mode', 4),
  ('G.657A2', 'Single Mode', 5),
  ('G.657A2 190', 'Single Mode', 6),
  ('G.657A2 200', 'Single Mode', 7),
  ('G.657A2 250', 'Single Mode', 8),
  ('G.657B1', 'Single Mode', 9),
  ('G.657B2', 'Single Mode', 10),
  ('G.652 D', 'Single Mode', 11),
  ('G.655', 'Single Mode', 12),
  ('G.652B', 'Single Mode', 13),
  ('G.655E', 'Single Mode', 14),
  ('OM1', 'Multi Mode', 1),
  ('OM2', 'Multi Mode', 2),
  ('OM3', 'Multi Mode', 3),
  ('OM4', 'Multi Mode', 4),
  ('OM5', 'Multi Mode', 5);

-- 3) Types already used on batches that are not in the standard list.
INSERT IGNORE INTO `fiber_types` (`name`, `category`)
SELECT DISTINCT TRIM(b.fiber_type), 'Other'
FROM `batches` b
WHERE TRIM(b.fiber_type) <> '';

SELECT `category`, COUNT(*) AS fiber_types FROM `fiber_types` GROUP BY `category`;
