-- ============================================================
--  Restaurant System - instalacja bazy danych
--
--  1. Utwórz bazę (np. w phpMyAdmin): Restaurant_System, utf8mb4_general_ci
--  2. Zaimportuj ten plik.
--  3. Zaloguj się: pracownik "Admin Admin", hasło "admin"
--     i od razu zmień hasło w Konfiguracja -> Pracownicy.
--
--  Masz starą bazę z poprzedniej wersji? Nie importuj niczego -
--  brakujące tabele i kolumny dodadzą się same przy pierwszym
--  otwarciu strony (php/db.php -> ensure_schema).
--
--  Pusta baza też zadziała: system sam utworzy wszystkie tabele.
-- ============================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+00:00";
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `current_logo` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `filename` varchar(255) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `upload_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `file_size` int(10) unsigned DEFAULT NULL,
  `mime_type` varchar(100) DEFAULT NULL,
  `settings_key` varchar(50) DEFAULT 'restaurant_logo',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employees` (
  `employee_id` int(11) NOT NULL AUTO_INCREMENT,
  `employee_name` varchar(50) NOT NULL,
  `employee_surname` varchar(50) NOT NULL,
  `employee_password` varchar(255) DEFAULT NULL,
  `grade_id` int(11) DEFAULT NULL,
  `language` varchar(10) DEFAULT NULL,
  `must_change_password` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`employee_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
INSERT INTO `employees` VALUES
(1,'Admin','Admin','$2y$10$D5inYMyiP6ES.80fo5gn2e4OSnbCIguM8mP1mj1AWX2u99i4nDHdy',1,NULL,1);
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `floors` (
  `floor_id` int(11) NOT NULL AUTO_INCREMENT,
  `floor_name` varchar(50) NOT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `layout_json` mediumtext DEFAULT NULL,
  `layout_rev` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`floor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `grades` (
  `grade_id` int(11) NOT NULL AUTO_INCREMENT,
  `grade_name` varchar(50) NOT NULL,
  `config_access` tinyint(4) DEFAULT 0,
  `chef_access` tinyint(4) DEFAULT 0,
  `waiter_access` tinyint(4) DEFAULT 0,
  `delete_dishes` tinyint(1) DEFAULT 0,
  `edit_dishes` tinyint(1) DEFAULT 0,
  `add_dishes` tinyint(1) DEFAULT 0,
  `delete_employees` tinyint(1) DEFAULT 0,
  `edit_employees` tinyint(1) DEFAULT 0,
  `add_employees` tinyint(1) DEFAULT 0,
  `delete_grades` tinyint(1) DEFAULT 0,
  `edit_grades` tinyint(1) DEFAULT 0,
  `add_grades` tinyint(1) DEFAULT 0,
  `edit_tables` tinyint(1) DEFAULT 0,
  `manage_settings` tinyint(1) DEFAULT 0,
  `view_stats` tinyint(1) DEFAULT 0,
  `delete_stats` tinyint(1) DEFAULT 0,
  PRIMARY KEY (`grade_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
INSERT INTO `grades` VALUES
(1,'Szef',1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1);
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `kitchen_history` (
  `history_id` int(11) NOT NULL AUTO_INCREMENT,
  `order_item_id` int(11) DEFAULT NULL,
  `dish_name` varchar(100) NOT NULL,
  `quantity` int(11) NOT NULL DEFAULT 1,
  `action_type` varchar(20) NOT NULL,
  `employee_id` int(11) DEFAULT NULL,
  `employee_name` varchar(100) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`history_id`),
  KEY `order_item_id` (`order_item_id`),
  KEY `employee_id` (`employee_id`),
  KEY `created_at` (`created_at`),
  CONSTRAINT `kitchen_history_ibfk_1` FOREIGN KEY (`order_item_id`) REFERENCES `order_items` (`item_id`) ON DELETE SET NULL,
  CONSTRAINT `kitchen_history_ibfk_2` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `login_attempts` (
  `attempt_id` int(11) NOT NULL AUTO_INCREMENT,
  `ip` varchar(45) NOT NULL,
  `employee_id` int(11) DEFAULT NULL,
  `attempted_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`attempt_id`),
  KEY `ip_time` (`ip`,`attempted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `menu` (
  `dish_id` int(11) NOT NULL AUTO_INCREMENT,
  `dish_name` varchar(100) NOT NULL,
  `dish_desc` text DEFAULT NULL,
  `dish_price` decimal(14,2) NOT NULL,
  `category_id` int(11) DEFAULT NULL,
  `image_path` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`dish_id`),
  KEY `category_id` (`category_id`),
  CONSTRAINT `menu_category_fk` FOREIGN KEY (`category_id`) REFERENCES `menu_categories` (`category_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `menu_categories` (
  `category_id` int(11) NOT NULL AUTO_INCREMENT,
  `category_name` varchar(50) NOT NULL,
  PRIMARY KEY (`category_id`),
  UNIQUE KEY `category_name` (`category_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `order_items` (
  `item_id` int(11) NOT NULL AUTO_INCREMENT,
  `order_id` int(11) NOT NULL,
  `dish_id` int(11) DEFAULT NULL,
  `dish_name` varchar(100) NOT NULL,
  `dish_price` decimal(14,2) NOT NULL DEFAULT 0.00,
  `quantity` int(11) NOT NULL DEFAULT 1,
  `note` varchar(255) DEFAULT NULL,
  `item_status` varchar(20) NOT NULL DEFAULT 'new',
  `claimed_by` int(11) DEFAULT NULL,
  `ready_at` datetime DEFAULT NULL,
  `category_name` varchar(50) DEFAULT NULL,
  `chef_name` varchar(101) DEFAULT NULL,
  PRIMARY KEY (`item_id`),
  KEY `order_id` (`order_id`),
  KEY `dish_id` (`dish_id`),
  KEY `claimed_by` (`claimed_by`),
  CONSTRAINT `order_items_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  CONSTRAINT `order_items_ibfk_2` FOREIGN KEY (`dish_id`) REFERENCES `menu` (`dish_id`) ON DELETE SET NULL,
  CONSTRAINT `order_items_ibfk_3` FOREIGN KEY (`claimed_by`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `orders` (
  `order_id` int(11) NOT NULL AUTO_INCREMENT,
  `session_id` int(11) NOT NULL,
  `waiter_id` int(11) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`order_id`),
  KEY `session_id` (`session_id`),
  KEY `waiter_id` (`waiter_id`),
  CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`session_id`) REFERENCES `table_sessions` (`session_id`) ON DELETE CASCADE,
  CONSTRAINT `orders_ibfk_2` FOREIGN KEY (`waiter_id`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `reservations` (
  `reservation_id` int(11) NOT NULL AUTO_INCREMENT,
  `table_id` int(11) NOT NULL,
  `guest_first` varchar(50) NOT NULL,
  `guest_last` varchar(50) NOT NULL,
  `phone` varchar(25) NOT NULL,
  `guests` int(11) NOT NULL DEFAULT 2,
  `starts_at` datetime NOT NULL,
  `ends_at` datetime NOT NULL,
  `note` varchar(255) DEFAULT NULL,
  `status` varchar(12) NOT NULL DEFAULT 'booked',
  `created_by` int(11) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`reservation_id`),
  KEY `table_time` (`table_id`,`starts_at`),
  KEY `starts_at` (`starts_at`),
  KEY `reservations_emp_fk` (`created_by`),
  CONSTRAINT `reservations_emp_fk` FOREIGN KEY (`created_by`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL,
  CONSTRAINT `reservations_table_fk` FOREIGN KEY (`table_id`) REFERENCES `restaurant_tables` (`table_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `restaurant_tables` (
  `table_id` int(11) NOT NULL AUTO_INCREMENT,
  `floor_id` int(11) DEFAULT NULL,
  `table_number` varchar(10) NOT NULL,
  `chairs` int(11) NOT NULL DEFAULT 4,
  `status` varchar(20) NOT NULL DEFAULT 'free',
  `pos_x` decimal(6,2) DEFAULT NULL,
  `pos_y` decimal(6,2) DEFAULT NULL,
  `width` decimal(5,2) NOT NULL DEFAULT 2.00,
  `height` decimal(5,2) NOT NULL DEFAULT 2.00,
  `shape` varchar(10) NOT NULL DEFAULT 'square',
  `rotation` smallint(6) NOT NULL DEFAULT 0,
  `occupied_since` datetime DEFAULT NULL,
  `occupied_reservation` int(11) DEFAULT NULL,
  `dirty_since` datetime DEFAULT NULL,
  PRIMARY KEY (`table_id`),
  KEY `floor_id` (`floor_id`),
  CONSTRAINT `restaurant_tables_ibfk_1` FOREIGN KEY (`floor_id`) REFERENCES `floors` (`floor_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `setting_key` varchar(50) NOT NULL,
  `setting_value` text DEFAULT NULL,
  `restaurant_logo` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
INSERT INTO `settings` VALUES
('currency','auto',NULL),
('floor_view','grid',NULL),
('language','pl',NULL),
('restaurant_name','Moja restauracja',NULL),
('schema_version','9',NULL),
('theme','atelier',NULL);
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_state` (
  `scope` varchar(20) NOT NULL,
  `version` bigint(20) NOT NULL DEFAULT 0,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`scope`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `table_sessions` (
  `session_id` int(11) NOT NULL AUTO_INCREMENT,
  `table_id` int(11) DEFAULT NULL,
  `waiter_id` int(11) DEFAULT NULL,
  `paid_by` int(11) DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'open',
  `total` decimal(14,2) NOT NULL DEFAULT 0.00,
  `opened_at` datetime NOT NULL DEFAULT current_timestamp(),
  `paid_at` datetime DEFAULT NULL,
  `bill_label` varchar(40) DEFAULT NULL,
  `table_label` varchar(10) DEFAULT NULL,
  `floor_label` varchar(50) DEFAULT NULL,
  `waiter_label` varchar(101) DEFAULT NULL,
  `paid_by_label` varchar(101) DEFAULT NULL,
  PRIMARY KEY (`session_id`),
  KEY `table_id` (`table_id`),
  KEY `waiter_id` (`waiter_id`),
  KEY `paid_by` (`paid_by`),
  KEY `status_paid` (`status`,`paid_at`),
  CONSTRAINT `table_sessions_ibfk_1` FOREIGN KEY (`table_id`) REFERENCES `restaurant_tables` (`table_id`) ON DELETE SET NULL,
  CONSTRAINT `table_sessions_ibfk_2` FOREIGN KEY (`waiter_id`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL,
  CONSTRAINT `table_sessions_ibfk_3` FOREIGN KEY (`paid_by`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

SET FOREIGN_KEY_CHECKS = 1;
