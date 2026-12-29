-- HFCL main server API - initial database setup
-- Schema generated from the current TypeORM entities (src/**/*.entity.ts) on MySQL 8.0.46 on 2026-12-28.
-- It already includes scripts/sql/001-016. Do not run those after this file.
-- Master data below was taken from the live HFCL_INFUTRIX database on 2026-12-17.
--
-- Contents:
--   * all 22 tables of the app (empty unless listed below)
--   * user_roles: the 5 default roles from src/database/seeds/role.seed.ts
--   * users: IT Admin only - itadmin@hfcl.com / Admin@1234 (change it after first login)
--   * config: plant, customers, cable types, cable profiles + their own wavelength configs (per
--     profile, not linked to the legacy global cable_wavelengths list, which is kept but unused by
--     the UI), SFG stages, fiber types (HFCL's "Fiber Type" sheet), OTDR devices, vernier calipers
--   * no batches, batch sessions, fiber tests, test events, AI responses, audit logs or login history
--     (testers create batches on the QA dashboard by typing the batch number, then pick the
--     customer, SFG stage, fiber type and cable profile there)
--
-- Usage:  mysql -u <user> -p <database> < initial-setup.sql
-- WARNING: drops and recreates the tables below in the selected database.

-- CREATE DATABASE IF NOT EXISTS `hfcl_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
-- USE `hfcl_db`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

-- ---------------------------------------------------------------- schema

DROP TABLE IF EXISTS `audit_logs`;
CREATE TABLE `audit_logs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int DEFAULT NULL,
  `action` enum('CREATE','UPDATE','DELETE') NOT NULL,
  `entity_name` varchar(100) NOT NULL,
  `entity_id` int DEFAULT NULL,
  `old_values` json DEFAULT NULL,
  `new_values` json DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `FK_bd2726fd31b35443f2245b93ba0` (`user_id`),
  CONSTRAINT `FK_bd2726fd31b35443f2245b93ba0` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `batch_cable_profiles`;
CREATE TABLE `batch_cable_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `batch_name` varchar(150) NOT NULL,
  `otdr_length_km` float DEFAULT NULL,
  `fiber_type` varchar(255) NOT NULL,
  `status` tinyint NOT NULL DEFAULT '0' COMMENT '0=pending, 1=in-progress, 2=completed',
  `verified_at` datetime DEFAULT NULL,
  `deleted` tinyint NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `plant_id` int DEFAULT NULL,
  `batch_id` int DEFAULT NULL,
  `cable_type_id` int DEFAULT NULL,
  `cable_profile_id` int DEFAULT NULL,
  `otdr_device_id` int DEFAULT NULL,
  `operator_id` int DEFAULT NULL,
  `customer_id` int DEFAULT NULL,
  `sfg_stage_id` int DEFAULT NULL,
  `verified_by_id` int DEFAULT NULL,
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_201cb55f74bcc718ca1697833c` (`plant_id`),
  KEY `IDX_959c11b6f12a3dee3f9d0cc2bb` (`batch_id`),
  KEY `IDX_3d2037b1b77bce2cfab4c4a26c` (`cable_type_id`),
  KEY `IDX_4b4a0fa9a48f5d59f9bfc08f75` (`cable_profile_id`),
  KEY `IDX_5912cfe6213beaade4b8a7e333` (`otdr_device_id`),
  KEY `IDX_e63b943395de6e06b828a1f562` (`operator_id`),
  KEY `IDX_c9236eb499fb1332d90a9c81d5` (`customer_id`),
  KEY `IDX_01887269d95d3cf0934b0cb375` (`sfg_stage_id`),
  KEY `IDX_28aa59c52efec9fc8c888ef50d` (`verified_by_id`),
  KEY `IDX_eff8e2b6f27948a9a9bcc03bfd` (`created_by_id`),
  KEY `IDX_53977ed27d3165bf15c055bd87` (`modified_by_id`),
  CONSTRAINT `FK_01887269d95d3cf0934b0cb3751` FOREIGN KEY (`sfg_stage_id`) REFERENCES `sfg_stages` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_201cb55f74bcc718ca1697833cf` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_28aa59c52efec9fc8c888ef50d3` FOREIGN KEY (`verified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_3d2037b1b77bce2cfab4c4a26c3` FOREIGN KEY (`cable_type_id`) REFERENCES `cable_types` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_4b4a0fa9a48f5d59f9bfc08f751` FOREIGN KEY (`cable_profile_id`) REFERENCES `cable_profiles` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_53977ed27d3165bf15c055bd875` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_5912cfe6213beaade4b8a7e3332` FOREIGN KEY (`otdr_device_id`) REFERENCES `otdr_devices` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_959c11b6f12a3dee3f9d0cc2bb8` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_c9236eb499fb1332d90a9c81d55` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_e63b943395de6e06b828a1f562d` FOREIGN KEY (`operator_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_eff8e2b6f27948a9a9bcc03bfdb` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `batch_cable_wavelength_testing`;
CREATE TABLE `batch_cable_wavelength_testing` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ior_value_in_nm` decimal(10,4) DEFAULT NULL,
  `fiber_value` decimal(10,4) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `batch_cable_profile_id` int NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_fb16d8ec6c41624351edbd90be` (`batch_cable_profile_id`,`ior_value_in_nm`),
  KEY `IDX_189d4324405ea3c20d9d8d0aa3` (`batch_cable_profile_id`),
  CONSTRAINT `FK_189d4324405ea3c20d9d8d0aa32` FOREIGN KEY (`batch_cable_profile_id`) REFERENCES `batch_cable_profiles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `batch_fiber_testing`;
CREATE TABLE `batch_fiber_testing` (
  `id` int NOT NULL AUTO_INCREMENT,
  `fiber_number` int DEFAULT '0',
  `testing_counter` int DEFAULT '0',
  `attribute1_name` varchar(255) DEFAULT NULL,
  `attribute1_value` varchar(255) DEFAULT NULL,
  `attribute2_name` varchar(255) DEFAULT NULL,
  `attribute2_value` varchar(255) DEFAULT NULL,
  `attribute3_name` varchar(255) DEFAULT NULL,
  `attribute3_value` varchar(255) DEFAULT NULL,
  `fiber_wavelengths` json DEFAULT NULL,
  `status` tinyint NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `batch_cable_profile_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_8d5e6f4d61ec79631b61426256` (`batch_cable_profile_id`),
  CONSTRAINT `FK_8d5e6f4d61ec79631b614262567` FOREIGN KEY (`batch_cable_profile_id`) REFERENCES `batch_cable_profiles` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `batch_physical_params`;
CREATE TABLE `batch_physical_params` (
  `id` int NOT NULL AUTO_INCREMENT,
  `iem` varchar(255) DEFAULT NULL,
  `oem_length_of_sfg_m` decimal(10,3) DEFAULT NULL,
  `inner_sheath_mm` decimal(10,3) DEFAULT NULL,
  `outer_sheath_mm` decimal(10,3) DEFAULT NULL,
  `cable_dia_mm` decimal(10,3) DEFAULT NULL,
  `tube_id_od_nm` decimal(10,3) DEFAULT NULL,
  `frp_dia_nm` decimal(10,3) DEFAULT NULL,
  `stripability_rib_separation` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `visual_inspection` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `wpt` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `wpt_drip` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `sheath_removal_r_lc` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `fiber_seg_of_ribbon` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `ribbon_print_qty` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `color_of_fiber` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `ribbon_rub_test` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `ribbon_stiffness` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `ribbon_separation` enum('OK','Not Ok','N/A') DEFAULT NULL,
  `remark` text,
  `status` enum('PASS','PENDING') NOT NULL DEFAULT 'PENDING',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `batch_cable_profile_id` int NOT NULL,
  `vernier_id` int DEFAULT NULL,
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_81477a1e782170abc0ba0018c4` (`batch_cable_profile_id`),
  KEY `IDX_134e0c335d138c8f45913c6dfd` (`vernier_id`),
  KEY `IDX_5c7765a2e92d4dda236fd2ea63` (`created_by_id`),
  KEY `IDX_4d04565c5e6d655d406158be5e` (`modified_by_id`),
  CONSTRAINT `FK_134e0c335d138c8f45913c6dfd1` FOREIGN KEY (`vernier_id`) REFERENCES `vernier_nos` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_4d04565c5e6d655d406158be5ee` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_5c7765a2e92d4dda236fd2ea639` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_81477a1e782170abc0ba0018c40` FOREIGN KEY (`batch_cable_profile_id`) REFERENCES `batch_cable_profiles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `batches`;
CREATE TABLE `batches` (
  `id` int NOT NULL AUTO_INCREMENT,
  `batch_name` varchar(150) NOT NULL,
  `fiber_type` varchar(255) NOT NULL,
  `status` tinyint NOT NULL DEFAULT '1',
  `deleted` tinyint NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `plant_id` int DEFAULT NULL,
  `customer_id` int DEFAULT NULL,
  `sfg_stage_id` int DEFAULT NULL,
  `cable_type_id` int DEFAULT NULL,
  `cable_profile_id` int DEFAULT NULL,
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  `assigned_to_id` int DEFAULT NULL,
  `assigned_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_270541ab7cb063c7eca95d0e16` (`plant_id`),
  KEY `IDX_4fccbd6f837bddb9ba69b0ac55` (`customer_id`),
  KEY `IDX_ed81055bcbf16bcbf270a52bf0` (`sfg_stage_id`),
  KEY `IDX_75f258a2c5185517c8ba4a1454` (`cable_type_id`),
  KEY `IDX_ce1490758a54be59d38ebf2ba0` (`cable_profile_id`),
  KEY `IDX_f974a4ff77f041c9be43ff026b` (`created_by_id`),
  KEY `IDX_29906ac7d3e9d17e65e5ee99a5` (`modified_by_id`),
  KEY `IDX_5571c6bf6dbeb2848ec92490a0` (`assigned_to_id`),
  CONSTRAINT `FK_270541ab7cb063c7eca95d0e16b` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_29906ac7d3e9d17e65e5ee99a54` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_5571c6bf6dbeb2848ec92490a03` FOREIGN KEY (`assigned_to_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_4fccbd6f837bddb9ba69b0ac550` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_75f258a2c5185517c8ba4a14549` FOREIGN KEY (`cable_type_id`) REFERENCES `cable_types` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_ce1490758a54be59d38ebf2ba0c` FOREIGN KEY (`cable_profile_id`) REFERENCES `cable_profiles` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_ed81055bcbf16bcbf270a52bf02` FOREIGN KEY (`sfg_stage_id`) REFERENCES `sfg_stages` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_f974a4ff77f041c9be43ff026b4` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `cable_profile_wavelength_configs`;
CREATE TABLE `cable_profile_wavelength_configs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `wavelength` int NOT NULL COMMENT 'Wavelength in nm, set on the cable profile; unique per cable_profile_id',
  `gri` decimal(6,4) NOT NULL,
  `min_attenuation` decimal(5,3) NOT NULL COMMENT 'Required: minimum attenuation in dB/km',
  `max_attenuation` decimal(5,3) NOT NULL COMMENT 'Required: maximum attenuation in dB/km, not below min_attenuation',
  `unit` varchar(10) NOT NULL DEFAULT 'dB/km',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `cable_profile_id` int DEFAULT NULL,
  `cable_wavelength_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_b03eb7e6155cd3c599289fb951` (`cable_profile_id`),
  KEY `IDX_aa040cd166d62f10657316c538` (`cable_wavelength_id`),
  CONSTRAINT `FK_aa040cd166d62f10657316c5380` FOREIGN KEY (`cable_wavelength_id`) REFERENCES `cable_wavelengths` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_b03eb7e6155cd3c599289fb9510` FOREIGN KEY (`cable_profile_id`) REFERENCES `cable_profiles` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `cable_profiles`;
CREATE TABLE `cable_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `profile_key_value` varchar(255) NOT NULL,
  `structure` json DEFAULT NULL,
  `status` tinyint NOT NULL DEFAULT '1',
  `deleted` tinyint NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `cable_type_id` int DEFAULT NULL,
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_916713b02f7ac3fc81ef5f4fdf` (`name`),
  UNIQUE KEY `IDX_793c25c28b7e68662efe31a30b` (`profile_key_value`),
  KEY `IDX_e5119d58b0fb8053a098067c8b` (`cable_type_id`),
  KEY `IDX_35340e5e5857656406833e144b` (`created_by_id`),
  KEY `IDX_023e6eae6af265b6fb5c5cbb97` (`modified_by_id`),
  CONSTRAINT `FK_023e6eae6af265b6fb5c5cbb971` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_35340e5e5857656406833e144b5` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_e5119d58b0fb8053a098067c8b0` FOREIGN KEY (`cable_type_id`) REFERENCES `cable_types` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `cable_types`;
CREATE TABLE `cable_types` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `attributes` json DEFAULT NULL,
  `status` tinyint NOT NULL DEFAULT '1',
  `deleted` tinyint NOT NULL DEFAULT '0',
  `parent_type_id` int DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UQ_cable_type_name` (`name`),
  KEY `IDX_10a383412dbee2e721573c1591` (`created_by_id`),
  KEY `IDX_ed71cb509dd9fdf72db86c6b22` (`modified_by_id`),
  KEY `FK_d4ec9415f953c2642180af81379` (`parent_type_id`),
  CONSTRAINT `FK_10a383412dbee2e721573c15913` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_d4ec9415f953c2642180af81379` FOREIGN KEY (`parent_type_id`) REFERENCES `cable_types` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_ed71cb509dd9fdf72db86c6b224` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `cable_wavelengths`;
CREATE TABLE `cable_wavelengths` (
  `id` int NOT NULL AUTO_INCREMENT,
  `value` int NOT NULL COMMENT 'Wavelength value in nm (e.g. 1310, 1550, 1625)',
  `wavelength_unit` varchar(10) NOT NULL DEFAULT 'nm',
  `gri` decimal(6,4) NOT NULL,
  `min_attenuation` decimal(5,3) DEFAULT NULL,
  `max_attenuation` decimal(5,3) DEFAULT NULL,
  `unit` varchar(10) NOT NULL DEFAULT 'dB/km',
  `version` int NOT NULL DEFAULT '1',
  `status` tinyint NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_913be3a6407d7f5dc388e86707` (`value`),
  KEY `IDX_45af55429de61d0034b91d6499` (`created_by_id`),
  KEY `IDX_32701cb3e2f782bb4d702b1587` (`modified_by_id`),
  CONSTRAINT `FK_32701cb3e2f782bb4d702b15875` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_45af55429de61d0034b91d64995` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `customers`;
CREATE TABLE `customers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `company_name` varchar(255) DEFAULT NULL,
  `address` text,
  `status` tinyint NOT NULL DEFAULT '1',
  `deleted` tinyint NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_8536b8b85c06969f84f0c098b0` (`email`),
  KEY `IDX_78c73bbdc2a390834b9a0136a4` (`created_by_id`),
  KEY `IDX_604e0fc4cc4f6a800a3396ec67` (`modified_by_id`),
  CONSTRAINT `FK_604e0fc4cc4f6a800a3396ec674` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_78c73bbdc2a390834b9a0136a43` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `fiber_test_event_readings`;
CREATE TABLE `fiber_test_event_readings` (
  `id` int NOT NULL AUTO_INCREMENT,
  `wavelength_nm` int NOT NULL,
  `measured_value` decimal(10,4) DEFAULT NULL,
  `min_limit` decimal(6,3) DEFAULT NULL,
  `max_limit` decimal(6,3) DEFAULT NULL,
  `in_range` tinyint DEFAULT NULL,
  `event_id` int NOT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_d8c4db5986131a7a7718623431` (`event_id`),
  KEY `IDX_7b8e419f5a39eb56c9126d3069` (`wavelength_nm`),
  CONSTRAINT `FK_d8c4db5986131a7a77186234313` FOREIGN KEY (`event_id`) REFERENCES `fiber_test_events` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `fiber_test_events`;
CREATE TABLE `fiber_test_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `fiber_number` int NOT NULL DEFAULT '0',
  `attempt` int NOT NULL DEFAULT '1',
  `result` enum('PASS','FAIL','NO_LIMIT','NO_READING') NOT NULL,
  `wavelengths_tested` int NOT NULL DEFAULT '0',
  `wavelengths_out_of_range` int NOT NULL DEFAULT '0',
  `is_backfilled` tinyint NOT NULL DEFAULT '0',
  `tested_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `image_path` varchar(255) DEFAULT NULL,
  `image_mime_type` varchar(50) DEFAULT NULL,
  `batch_fiber_testing_id` int DEFAULT NULL,
  `batch_cable_profile_id` int DEFAULT NULL,
  `tested_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_d128c5876ab7d915c41cb4229c` (`batch_fiber_testing_id`),
  KEY `IDX_553d724198a9ccc4338e5f2910` (`batch_cable_profile_id`,`tested_at`),
  KEY `IDX_e96191ed7db53b90720e092f63` (`tested_by_id`,`tested_at`),
  KEY `IDX_d3f58c2a1172a4aed9d80c308c` (`tested_at`),
  CONSTRAINT `FK_80bf76b75453515480579ef5dd2` FOREIGN KEY (`tested_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_ae13dc20755d66b49df67b7dfeb` FOREIGN KEY (`batch_cable_profile_id`) REFERENCES `batch_cable_profiles` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_d128c5876ab7d915c41cb4229ce` FOREIGN KEY (`batch_fiber_testing_id`) REFERENCES `batch_fiber_testing` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `fiber_testing_ai_response`;
CREATE TABLE `fiber_testing_ai_response` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ai_response` json DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `batch_cable_profile_id` int DEFAULT NULL,
  `batch_fiber_testing_id` int DEFAULT NULL,
  `fiber_test_event_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_87c3126bfb6c530b78381cd8d6` (`batch_cable_profile_id`),
  KEY `IDX_c3e4a545f7e4b7240600a8ed3c` (`batch_fiber_testing_id`),
  KEY `IDX_8cb8223508a3ccf86ee63ecb3c` (`fiber_test_event_id`),
  CONSTRAINT `FK_87c3126bfb6c530b78381cd8d63` FOREIGN KEY (`batch_cable_profile_id`) REFERENCES `batch_cable_profiles` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_8cb8223508a3ccf86ee63ecb3cb` FOREIGN KEY (`fiber_test_event_id`) REFERENCES `fiber_test_events` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_c3e4a545f7e4b7240600a8ed3cb` FOREIGN KEY (`batch_fiber_testing_id`) REFERENCES `batch_fiber_testing` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `fiber_types`;
CREATE TABLE `fiber_types` (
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

DROP TABLE IF EXISTS `login_history`;
CREATE TABLE `login_history` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int DEFAULT NULL,
  `email` varchar(255) NOT NULL,
  `status` enum('success','failed') NOT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` text,
  `failure_reason` varchar(255) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `FK_ad9ce49cb73c0b33746a56b6bd1` (`user_id`),
  CONSTRAINT `FK_ad9ce49cb73c0b33746a56b6bd1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `otdr_devices`;
CREATE TABLE `otdr_devices` (
  `id` int NOT NULL AUTO_INCREMENT,
  `device_name` varchar(150) NOT NULL,
  `device_id` varchar(100) NOT NULL,
  `ip_address` varchar(45) NOT NULL,
  `port` int NOT NULL,
  `manufacturer` varchar(150) NOT NULL,
  `model` varchar(150) NOT NULL,
  `serial_number` varchar(150) NOT NULL,
  `plant_id` int NOT NULL,
  `calibration_due_date` date DEFAULT NULL,
  `status` tinyint NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_1bc0bed68fcc5782dfe0838899` (`device_id`),
  KEY `IDX_93e5baaaec512c957906b92b25` (`created_by_id`),
  KEY `IDX_3b0c9245e687cdda311808fb97` (`modified_by_id`),
  KEY `FK_dcee09c0721947e4f1548bd66da` (`plant_id`),
  CONSTRAINT `FK_3b0c9245e687cdda311808fb97e` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_93e5baaaec512c957906b92b251` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_dcee09c0721947e4f1548bd66da` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `plants`;
CREATE TABLE `plants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_name` varchar(150) NOT NULL,
  `location` varchar(255) NOT NULL,
  `status` tinyint NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_7ddb6b28fab12754b6d8c2d638` (`created_by_id`),
  KEY `IDX_55e14e7dce38c2de05e827f934` (`modified_by_id`),
  CONSTRAINT `FK_55e14e7dce38c2de05e827f9343` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_7ddb6b28fab12754b6d8c2d6388` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `sfg_stages`;
CREATE TABLE `sfg_stages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `code` varchar(20) DEFAULT NULL,
  `sequence` int NOT NULL,
  `status` tinyint NOT NULL DEFAULT '1',
  `deleted` tinyint NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_fad4726000447d32226f8107c6` (`name`),
  KEY `IDX_06d3cd247b33b7b72f0884ee92` (`created_by_id`),
  KEY `IDX_6e4a905e0dedc0e313949b3b13` (`modified_by_id`),
  CONSTRAINT `FK_06d3cd247b33b7b72f0884ee921` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_6e4a905e0dedc0e313949b3b139` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `user_roles`;
CREATE TABLE `user_roles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `role` varchar(100) NOT NULL,
  `identifier` varchar(100) NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_0475850442d60bd704c5804155` (`role`),
  UNIQUE KEY `IDX_731b1b6262b3a389eed1c522f9` (`identifier`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `first_name` varchar(100) NOT NULL,
  `last_name` varchar(100) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `status` enum('active','inactive','suspended') NOT NULL DEFAULT 'active',
  `deleted` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `role_id` int DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `created_by_id` int DEFAULT NULL,
  `modified_by_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_97672ac88f789774dd47f7c8be` (`email`),
  KEY `IDX_5b4ce76d2cdc97db5237fd965a` (`plant_id`),
  KEY `FK_a2cecd1a3531c0b041e29ba46e1` (`role_id`),
  KEY `FK_1bbd34899b8e74ef2a7f3212806` (`created_by_id`),
  KEY `FK_4c0c5c77e1e8b0618cc6cf22f5c` (`modified_by_id`),
  CONSTRAINT `FK_1bbd34899b8e74ef2a7f3212806` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_4c0c5c77e1e8b0618cc6cf22f5c` FOREIGN KEY (`modified_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_5b4ce76d2cdc97db5237fd965ae` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `FK_a2cecd1a3531c0b041e29ba46e1` FOREIGN KEY (`role_id`) REFERENCES `user_roles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TABLE IF EXISTS `vernier_nos`;
CREATE TABLE `vernier_nos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `vernier_no` varchar(100) NOT NULL,
  `calibration_due_date` date DEFAULT NULL,
  `status` tinyint NOT NULL DEFAULT '1',
  `deleted` tinyint NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `modified_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_85bca26e6c2d509a90446323bd` (`vernier_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------- default roles and users

INSERT INTO `user_roles` (`id`, `role`, `identifier`, `created_at`, `modified_at`) VALUES
  (1, 'Plant Operator', 'Plant_Operator', '2026-12-17 06:40:16.918', '2026-12-17 06:40:16.918'),
  (2, 'QC Inspector', 'QC_Inspector', '2026-12-17 06:40:16.918', '2026-12-17 06:40:16.918'),
  (3, 'Plant Supervisor', 'Plant_Supervisor', '2026-12-17 06:40:16.918', '2026-12-17 06:40:16.918'),
  (4, 'IT Admin', 'Admin', '2026-12-17 06:40:16.918', '2026-12-17 06:40:16.918'),
  (5, 'Central Auditor', 'Central_Auditor', '2026-12-17 06:40:16.918', '2026-12-17 06:40:16.918');

INSERT INTO `users` (`id`, `first_name`, `last_name`, `email`, `password`, `role_id`, `status`, `deleted`, `created_at`, `modified_at`, `created_by_id`, `modified_by_id`, `plant_id`) VALUES
  (1, 'IT', 'Admin', 'itadmin@hfcl.com', '$2b$10$FNcQV2YuvPKZU4Znup3b3uu.71BL7zV/cd9iHTeG.ePTEh8WH1cfq', 4, 'active', 0, '2026-12-17 06:40:16.918', '2026-12-17 06:40:16.918', NULL, NULL, NULL);

-- ---------------------------------------------------------------- config / master data

-- plants (1)
INSERT INTO `plants` (`id`, `plant_name`, `location`, `created_at`, `modified_at`, `created_by_id`, `modified_by_id`, `status`) VALUES
  (1, 'Optical Fiber & Optical Fiber Cable Plant', 'Hyderabad', '2026-05-07 08:41:19.726464', '2026-05-07 08:41:19.726464', 1, 1, 1);

-- customers (2)
INSERT INTO `customers` (`id`, `name`, `phone`, `email`, `company_name`, `address`, `status`, `deleted`, `created_at`, `updated_at`, `created_by_id`, `modified_by_id`) VALUES
  (1, 'POLYTRADE ROMANIA', '+91-9811045623', 'rajesh.verma@fibergridnetworks.com', 'POLYTRADE ROMANIA', 'Plot 18, Sector 44, Gurugram, Haryana 122003', 1, 0, '2026-05-07 08:49:02.945412', '2026-05-20 07:45:30.000000', 1, 1),
  (2, 'Idea', '+91-9873321458', 'ananya.mehta@nexalinktelecom.in', 'Idea', '2nd Floor, Sigma Tech Park, Hinjewadi Phase 2, Pune, Maharashtra 411057', 1, 0, '2026-05-07 08:49:22.212384', '2026-05-20 07:45:52.000000', 1, 1);

-- cable_types (3)
INSERT INTO `cable_types` (`id`, `name`, `attributes`, `status`, `deleted`, `parent_type_id`, `created_at`, `updated_at`, `created_by_id`, `modified_by_id`) VALUES
  (1, 'IBR', '[{\"attribute_name\": \"Strand\", \"attribute_markings\": false, \"attribute_color_count\": 24}, {\"attribute_name\": \"Ribbon\", \"attribute_markings\": true, \"attribute_color_count\": 0}, {\"attribute_name\": \"Fiber\", \"attribute_markings\": true, \"attribute_color_count\": 12}]', 1, 0, NULL, '2026-05-07 08:50:23.380213', '2026-05-07 08:50:23.380213', 1, 1),
  (2, 'Flat Ribbon', '[{\"attribute_name\": \"Ribbon\", \"attribute_markings\": true, \"attribute_color_count\": 0}, {\"attribute_name\": \"Fiber\", \"attribute_markings\": false, \"attribute_color_count\": 12}]', 1, 0, NULL, '2026-05-07 09:38:27.126693', '2026-05-07 09:38:27.126693', 1, 1),
  (3, 'Multi Tube', '[{\"attribute_name\": \"Tube\", \"attribute_markings\": false, \"attribute_color_count\": 0}, {\"attribute_name\": \"Fiber\", \"attribute_markings\": true, \"attribute_color_count\": 12}]', 1, 0, NULL, '2026-05-07 09:38:30.004279', '2026-05-07 09:38:30.004279', 1, 1);

-- cable_wavelengths (3)
INSERT INTO `cable_wavelengths` (`id`, `value`, `unit`, `status`, `created_at`, `updated_at`, `created_by_id`, `modified_by_id`, `wavelength_unit`, `gri`, `min_attenuation`, `max_attenuation`, `version`) VALUES
  (1, 1310, 'dB/km', 1, '2026-05-13 07:19:42.404995', '2026-05-13 07:19:42.404995', 1, 1, 'nm', '1.4670', '0.300', '0.400', 1),
  (2, 1550, 'dB/km', 1, '2026-05-13 07:19:58.810003', '2026-05-13 07:19:58.810003', 1, 1, 'nm', '1.4680', '0.180', '0.250', 1),
  (3, 1625, 'dB/km', 1, '2026-05-13 07:20:13.532932', '2026-05-13 07:20:13.532932', 1, 1, 'nm', '1.4680', '0.200', '0.300', 1);

-- cable_profiles (23)
INSERT INTO `cable_profiles` (`id`, `created_at`, `modified_at`, `created_by_id`, `modified_by_id`, `status`, `name`, `deleted`, `cable_type_id`, `profile_key_value`, `structure`) VALUES
  (1, '2026-09-02 08:36:53.162186', '2026-09-02 08:36:53.162186', 1, 1, 1, '6*24*12 IBR', 0, 1, '6S_24R_12F', NULL),
  (2, '2026-09-02 08:37:25.750594', '2026-09-02 08:37:25.750594', 1, 1, 1, '12*24*12 IBR', 0, 1, '12S_24R_12F', NULL),
  (3, '2026-09-02 08:48:53.209104', '2026-09-02 08:48:53.209104', 1, 1, 1, '12*18*16 IBR', 0, 1, '12S_18R_16F', NULL),
  (4, '2026-09-02 09:17:16.527606', '2026-09-02 09:17:16.527606', 1, 1, 1, '24*24*12 IBR', 0, 1, '24S_24R_12F', NULL),
  (5, '2026-09-02 09:17:31.816446', '2026-09-02 09:17:31.816446', 1, 1, 1, '36*12 Flat Ribbon', 0, 2, '36R_12F_FLAT_RIBBON', NULL),
  (6, '2026-09-02 09:17:44.580017', '2026-09-02 09:17:44.580017', 1, 1, 1, '12*12 Flat Ribbon', 0, 2, '12R_12F_FLAT_RIBBON', NULL),
  (7, '2026-09-02 09:17:57.284051', '2026-09-02 09:17:57.284051', 1, 1, 1, '12*24 Flat Ribbon', 0, 2, '12R_24F_FLAT_RIBBON', NULL),
  (8, '2026-09-02 09:18:27.451157', '2026-09-02 09:18:27.451157', 1, 1, 1, '12*36 Flat Ribbon', 0, 2, '12R_36F_FLAT_RIBBON', NULL),
  (9, '2026-09-02 09:18:39.591085', '2026-09-02 09:18:39.591085', 1, 1, 1, '24*12 Flat Ribbon', 0, 2, '24R_12F_FLAT_RIBBON', NULL),
  (10, '2026-09-02 09:18:55.664466', '2026-09-02 09:18:55.664466', 1, 1, 1, '24*24 Flat Ribbon', 0, 2, '24R_24F_FLAT_RIBBON', NULL),
  (11, '2026-09-02 09:19:00.825923', '2026-09-02 09:19:00.825923', 1, 1, 1, '24*36 Flat Ribbon', 0, 2, '24R_36F_FLAT_RIBBON', NULL),
  (13, '2026-09-02 09:19:56.314140', '2026-09-02 09:19:56.314140', 1, 1, 1, '24*12 Multi Tube', 0, 3, '24T_12F_MULTI_TUBE_PROFILE1', NULL),
  (14, '2026-09-02 09:20:19.228830', '2026-09-02 09:20:19.228830', 1, 1, 1, '24*36 Multi Tube', 0, 3, '24T_36F_MULTI_TUBE_PROFILE2', NULL),
  (15, '2026-09-02 09:20:30.554684', '2026-09-02 09:20:30.554684', 1, 1, 1, '8*12 Multi Tube', 0, 3, '8T_12F_MULTI_TUBE', NULL),
  (16, '2026-09-02 09:20:40.795004', '2026-09-02 09:20:40.795004', 1, 1, 1, '8*24 Multi Tube', 0, 3, '8T_24F_MULTI_TUBE', NULL),
  (17, '2026-09-02 09:20:53.351981', '2026-09-02 09:20:53.351981', 1, 1, 1, '8*36 Multi Tube', 0, 3, '8T_36F_MULTI_TUBE', NULL),
  (18, '2026-09-02 09:21:15.733920', '2026-09-02 09:21:15.733920', 1, 1, 1, '12*12 Multi Tube', 0, 3, '12T_12F_MULTI_TUBE', NULL),
  (19, '2026-09-02 09:21:33.348655', '2026-09-02 09:21:33.348655', 1, 1, 1, '12*24 Multi Tube', 0, 3, '12T_24F_MULTI_TUBE', NULL),
  (20, '2026-09-02 09:21:48.001381', '2026-09-02 09:21:48.001381', 1, 1, 1, '12*36 Multi Tube', 0, 3, '12T_36F_MULTI_TUBE', NULL),
  (21, '2026-09-02 09:21:59.207845', '2026-09-02 09:21:59.207845', 1, 1, 1, '24*12 Multi Tube (3S)', 0, 3, '24T_12F_MULTI_TUBE_3S', NULL),
  (22, '2026-09-02 09:22:10.910065', '2026-09-02 09:22:10.910065', 1, 1, 1, '24*24 Multi Tube (12S)', 0, 3, '24T_24F_MULTI_TUBE_12S', NULL),
  (23, '2026-09-02 09:22:22.077563', '2026-09-02 09:22:22.077563', 1, 1, 1, '24*36 Multi Tube (12S)', 0, 3, '24T_36F_MULTI_TUBE_12S', NULL),
  (24, '2026-09-02 09:22:35.972217', '2026-09-02 09:22:35.972217', 1, 1, 1, '24*24 Multi Tube (3S)', 0, 3, '24T_24F_MULTI_TUBE_3S', NULL);

-- cable_profile_wavelength_configs (67)
INSERT INTO `cable_profile_wavelength_configs` (`id`, `cable_profile_id`, `cable_wavelength_id`, `gri`, `min_attenuation`, `max_attenuation`, `unit`, `created_at`, `updated_at`, `wavelength`) VALUES
  (39, 1, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 08:36:53.165121', '2026-09-02 08:36:53.165121', 1310),
  (40, 1, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 08:36:53.166353', '2026-09-02 08:36:53.166353', 1550),
  (41, 1, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 08:36:53.167400', '2026-09-02 08:36:53.167400', 1625),
  (42, 2, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 08:37:25.753521', '2026-09-02 08:37:25.753521', 1310),
  (43, 2, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 08:37:25.754688', '2026-09-02 08:37:25.754688', 1550),
  (44, 2, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 08:37:25.757580', '2026-09-02 08:37:25.757580', 1625),
  (45, 3, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 08:48:53.211713', '2026-09-02 08:48:53.211713', 1310),
  (46, 3, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 08:48:53.212768', '2026-09-02 08:48:53.212768', 1550),
  (47, 3, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 08:48:53.213982', '2026-09-02 08:48:53.213982', 1625),
  (48, 4, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:17:16.530943', '2026-09-02 09:17:16.530943', 1310),
  (49, 4, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:17:16.532198', '2026-09-02 09:17:16.532198', 1550),
  (50, 4, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:17:16.533218', '2026-09-02 09:17:16.533218', 1625),
  (51, 5, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:17:31.819938', '2026-09-02 09:17:31.819938', 1310),
  (52, 5, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:17:31.821117', '2026-09-02 09:17:31.821117', 1550),
  (53, 5, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:17:31.822101', '2026-09-02 09:17:31.822101', 1625),
  (54, 6, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:17:44.582060', '2026-09-02 09:17:44.582060', 1310),
  (55, 6, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:17:44.583126', '2026-09-02 09:17:44.583126', 1550),
  (56, 6, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:17:44.584047', '2026-09-02 09:17:44.584047', 1625),
  (57, 7, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:17:57.285910', '2026-09-02 09:17:57.285910', 1310),
  (58, 7, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:17:57.286858', '2026-09-02 09:17:57.286858', 1550),
  (59, 7, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:17:57.287752', '2026-09-02 09:17:57.287752', 1625),
  (60, 8, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:18:27.455187', '2026-09-02 09:18:27.455187', 1310),
  (61, 8, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:18:27.457173', '2026-09-02 09:18:27.457173', 1550),
  (62, 8, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:18:27.458356', '2026-09-02 09:18:27.458356', 1625),
  (63, 9, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:18:39.595229', '2026-09-02 09:18:39.595229', 1310),
  (64, 9, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:18:39.596626', '2026-09-02 09:18:39.596626', 1550),
  (65, 9, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:18:39.598292', '2026-09-02 09:18:39.598292', 1625),
  (66, 10, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:18:55.666919', '2026-09-02 09:18:55.666919', 1310),
  (67, 10, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:18:55.668571', '2026-09-02 09:18:55.668571', 1550),
  (68, 10, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:18:55.669952', '2026-09-02 09:18:55.669952', 1625),
  (69, 11, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:19:00.829182', '2026-09-02 09:19:00.829182', 1310),
  (70, 13, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:19:56.316254', '2026-09-02 09:19:56.316254', 1310),
  (71, 13, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:19:56.317414', '2026-09-02 09:19:56.317414', 1550),
  (72, 13, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:19:56.318627', '2026-09-02 09:19:56.318627', 1625),
  (73, 14, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:20:19.232393', '2026-09-02 09:20:19.232393', 1310),
  (74, 14, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:20:19.233837', '2026-09-02 09:20:19.233837', 1550),
  (75, 14, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:20:19.234757', '2026-09-02 09:20:19.234757', 1625),
  (76, 15, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:20:30.559868', '2026-09-02 09:20:30.559868', 1310),
  (77, 15, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:20:30.562291', '2026-09-02 09:20:30.562291', 1550),
  (78, 15, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:20:30.564835', '2026-09-02 09:20:30.564835', 1625),
  (79, 16, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:20:40.797768', '2026-09-02 09:20:40.797768', 1310),
  (80, 16, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:20:40.798890', '2026-09-02 09:20:40.798890', 1550),
  (81, 16, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:20:40.800032', '2026-09-02 09:20:40.800032', 1625),
  (82, 17, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:20:53.355301', '2026-09-02 09:20:53.355301', 1310),
  (83, 17, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:20:53.356890', '2026-09-02 09:20:53.356890', 1550),
  (84, 17, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:20:53.357835', '2026-09-02 09:20:53.357835', 1625),
  (85, 18, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:21:15.738022', '2026-09-02 09:21:15.738022', 1310),
  (86, 18, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:21:15.739477', '2026-09-02 09:21:15.739477', 1550),
  (87, 18, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:21:15.741449', '2026-09-02 09:21:15.741449', 1625),
  (88, 19, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:21:33.351159', '2026-09-02 09:21:33.351159', 1310),
  (89, 19, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:21:33.352097', '2026-09-02 09:21:33.352097', 1550),
  (90, 19, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:21:33.352953', '2026-09-02 09:21:33.352953', 1625),
  (91, 20, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:21:48.007034', '2026-09-02 09:21:48.007034', 1310),
  (92, 20, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:21:48.009950', '2026-09-02 09:21:48.009950', 1550),
  (93, 20, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:21:48.011210', '2026-09-02 09:21:48.011210', 1625),
  (94, 21, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:21:59.209849', '2026-09-02 09:21:59.209849', 1310),
  (95, 21, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:21:59.210774', '2026-09-02 09:21:59.210774', 1550),
  (96, 21, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:21:59.212000', '2026-09-02 09:21:59.212000', 1625),
  (97, 22, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:22:10.912899', '2026-09-02 09:22:10.912899', 1310),
  (98, 22, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:22:10.914109', '2026-09-02 09:22:10.914109', 1550),
  (99, 22, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:22:10.915255', '2026-09-02 09:22:10.915255', 1625),
  (100, 23, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:22:22.080463', '2026-09-02 09:22:22.080463', 1310),
  (101, 23, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:22:22.081801', '2026-09-02 09:22:22.081801', 1550),
  (102, 23, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:22:22.082905', '2026-09-02 09:22:22.082905', 1625),
  (103, 24, NULL, '1.4670', '0.300', '0.400', 'dB/km', '2026-09-02 09:22:35.974982', '2026-09-02 09:22:35.974982', 1310),
  (104, 24, NULL, '1.4680', '0.180', '0.250', 'dB/km', '2026-09-02 09:22:35.975931', '2026-09-02 09:22:35.975931', 1550),
  (105, 24, NULL, '1.4680', '0.200', '0.300', 'dB/km', '2026-09-02 09:22:35.978301', '2026-09-02 09:22:35.978301', 1625);

-- sfg_stages (4)
INSERT INTO `sfg_stages` (`id`, `name`, `code`, `sequence`, `status`, `deleted`, `created_at`, `updated_at`, `created_by_id`, `modified_by_id`) VALUES
  (1, 'Tubing', 'Tubing', 1, 1, 1, '2026-05-12 07:30:45.000000', '2026-05-19 10:40:21.000000', NULL, NULL),
  (2, 'Stranding', 'Stranding', 2, 1, 1, '2026-05-12 07:31:03.000000', '2026-05-19 10:40:21.000000', NULL, NULL),
  (3, 'Sheathing', 'Sheathing', 3, 1, 0, '2026-05-12 07:31:21.000000', '2026-05-12 07:31:21.000000', NULL, NULL),
  (4, 'Ribbon', 'Ribbon', 4, 1, 1, '2026-05-12 07:57:35.000000', '2026-05-19 10:40:21.000000', NULL, NULL);

-- fiber_types (19)
INSERT INTO `fiber_types` (`id`, `name`, `category`, `sort_order`) VALUES
  (1, 'G.657A1', 'Single Mode', 1),
  (2, 'G.657A1 200', 'Single Mode', 2),
  (3, 'G.657A1 250', 'Single Mode', 3),
  (4, 'G.657A1 190', 'Single Mode', 4),
  (5, 'G.657A2', 'Single Mode', 5),
  (6, 'G.657A2 190', 'Single Mode', 6),
  (7, 'G.657A2 200', 'Single Mode', 7),
  (8, 'G.657A2 250', 'Single Mode', 8),
  (9, 'G.657B1', 'Single Mode', 9),
  (10, 'G.657B2', 'Single Mode', 10),
  (11, 'G.652 D', 'Single Mode', 11),
  (12, 'G.655', 'Single Mode', 12),
  (13, 'G.652B', 'Single Mode', 13),
  (14, 'G.655E', 'Single Mode', 14),
  (15, 'OM1', 'Multi Mode', 1),
  (16, 'OM2', 'Multi Mode', 2),
  (17, 'OM3', 'Multi Mode', 3),
  (18, 'OM4', 'Multi Mode', 4),
  (19, 'OM5', 'Multi Mode', 5);

-- otdr_devices (2)
INSERT INTO `otdr_devices` (`id`, `device_name`, `device_id`, `ip_address`, `port`, `manufacturer`, `model`, `serial_number`, `plant_id`, `created_at`, `modified_at`, `created_by_id`, `modified_by_id`, `status`, `calibration_due_date`) VALUES
  (1, 'OTDR-NCR-P1-07', 'EXFO-NCR-0007', '192.168.1.38', 2283, 'EXFO', 'FTBx-735C', 'EX-2025-18477', 1, '2026-05-07 08:46:56.039321', '2026-11-02 15:06:41.000000', 1, 1, 1, NULL),
  (2, 'OTDR-PC-A1-08', 'EXFO-NCR-0006', '192.168.1.38', 2283, 'Nike', 'Jordan', 'EX-2023-22', 1, '2026-05-12 06:50:27.246476', '2026-11-02 15:06:54.000000', 1, 1, 1, NULL);

-- vernier_nos (2)
INSERT INTO `vernier_nos` (`id`, `vernier_no`, `status`, `created_at`, `modified_at`, `calibration_due_date`, `deleted`) VALUES
  (1, 'ABC-12345', 1, '2026-07-09 10:47:31.000000', '2026-11-02 15:07:23.000000', '2027-01-31', 0),
  (2, 'ABC-67890', 1, '2026-07-09 10:47:31.000000', '2026-11-02 15:07:35.000000', '2027-01-15', 0);

SET FOREIGN_KEY_CHECKS = 1;
