-- 智慧农业大棚管理平台 · MySQL 8.x 部署 Schema
-- 说明：本项目开发环境使用 Node.js 内置 SQLite（node:sqlite）零依赖运行，
--       迁移到既有 MySQL 服务器时可直接执行本文件，并按需替换数据访问层。

CREATE DATABASE IF NOT EXISTS agri_platform DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE agri_platform;

-- 1. 用户与角色
CREATE TABLE IF NOT EXISTS sys_users (
  user_id INT PRIMARY KEY AUTO_INCREMENT,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('ADMIN','FARMER','USER') NOT NULL DEFAULT 'USER',
  display_name VARCHAR(50) NOT NULL,
  phone VARCHAR(20),
  status ENUM('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. 大棚地块
CREATE TABLE IF NOT EXISTS plots (
  plot_id INT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(64) NOT NULL,
  greenhouse_id VARCHAR(32) NOT NULL,
  zone VARCHAR(32) NOT NULL,
  area DECIMAL(8,1) NOT NULL,
  crop_type VARCHAR(50) NOT NULL,
  variety VARCHAR(50),
  status ENUM('AVAILABLE','ADOPTED') NOT NULL DEFAULT 'AVAILABLE',
  price_per_season DECIMAL(10,2) NOT NULL,
  farmer_id INT,
  video_url VARCHAR(255),
  image_url VARCHAR(500),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_plots_farmer (farmer_id),
  CONSTRAINT fk_plots_farmer FOREIGN KEY (farmer_id) REFERENCES sys_users(user_id)
) ENGINE=InnoDB;

-- 3. 环境监测
CREATE TABLE IF NOT EXISTS monitoring_devices (
  device_id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  zone VARCHAR(32) NOT NULL,
  crop_type VARCHAR(50) NOT NULL,
  status ENUM('online','offline') NOT NULL DEFAULT 'online',
  last_seen DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sensor_readings (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  device_id VARCHAR(32) NOT NULL,
  temp DECIMAL(5,1) NOT NULL,
  humidity DECIMAL(5,1) NOT NULL,
  soil_moisture DECIMAL(5,1) NOT NULL,
  light DECIMAL(10,1) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_readings_device_time (device_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS alerts (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  device_id VARCHAR(32) NOT NULL,
  level ENUM('NORMAL','WARNING','CRITICAL') NOT NULL,
  advice VARCHAR(500) NOT NULL,
  status ENUM('pending','accepted','corrected','rejected','resolved') NOT NULL DEFAULT 'pending',
  needs_review TINYINT(1) NOT NULL DEFAULT 0,
  feedback_note VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME,
  KEY idx_alerts_device_status (device_id, status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS crop_thresholds (
  crop_type VARCHAR(50) PRIMARY KEY,
  temp_max DECIMAL(5,1) NOT NULL,
  temp_min DECIMAL(5,1) NOT NULL,
  humidity_min DECIMAL(5,1) NOT NULL,
  humidity_max DECIMAL(5,1) NOT NULL,
  soil_moisture_min DECIMAL(5,1) NOT NULL,
  light_threshold DECIMAL(10,1) NOT NULL
) ENGINE=InnoDB;

-- 4. 农产品认养
CREATE TABLE IF NOT EXISTS adoption_orders (
  order_id VARCHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  plot_id INT NOT NULL,
  crop_type VARCHAR(50) NOT NULL,
  variety VARCHAR(50),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status ENUM('GROWING','READY_TO_HARVEST','HARVESTED','EXPIRED') NOT NULL DEFAULT 'GROWING',
  total_amount DECIMAL(10,2) NOT NULL,
  harvest_method ENUM('SELF','DELIVERY'),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_adoption_user (user_id),
  KEY idx_adoption_plot (plot_id),
  CONSTRAINT fk_adoption_user FOREIGN KEY (user_id) REFERENCES sys_users(user_id),
  CONSTRAINT fk_adoption_plot FOREIGN KEY (plot_id) REFERENCES plots(plot_id)
) ENGINE=InnoDB;

-- 5. 有机商城
CREATE TABLE IF NOT EXISTS mall_products (
  product_id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  category VARCHAR(32) NOT NULL DEFAULT '鲜果',
  price DECIMAL(10,2) NOT NULL,
  stock_count INT NOT NULL DEFAULT 0,
  is_presale TINYINT(1) NOT NULL DEFAULT 0,
  harvest_date DATE,
  status ENUM('ON_SALE','SOLD_OUT','OFFLINE') NOT NULL DEFAULT 'ON_SALE',
  plot_id INT,
  trace_code VARCHAR(64) UNIQUE,
  image_url VARCHAR(500),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cart_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_cart_user_product (user_id, product_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS mall_orders (
  order_id VARCHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  total_amount DECIMAL(10,2) NOT NULL,
  status ENUM('PAID','SHIPPED','DONE','CANCELLED') NOT NULL DEFAULT 'PAID',
  receiver VARCHAR(50),
  phone VARCHAR(20),
  address VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mall_orders_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS mall_order_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  order_id VARCHAR(64) NOT NULL,
  product_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  qty INT NOT NULL,
  trace_code VARCHAR(64),
  KEY idx_order_items_order (order_id)
) ENGINE=InnoDB;

-- 6. 智能设备与自动化规则
CREATE TABLE IF NOT EXISTS iot_devices (
  device_id VARCHAR(64) PRIMARY KEY,
  device_name VARCHAR(50) NOT NULL,
  type ENUM('SPRINKLER','SHADE_NET','VENTILATOR','LIGHT') NOT NULL,
  control_type ENUM('SWITCH','REVERSE','PERCENTAGE') NOT NULL,
  current_status JSON,
  last_heartbeat DATETIME,
  plot_id INT,
  owner_id INT,
  auto_mode TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_iot_owner (owner_id),
  CONSTRAINT fk_iot_device_plot FOREIGN KEY (plot_id) REFERENCES plots(plot_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS auto_rules (
  rule_id INT PRIMARY KEY AUTO_INCREMENT,
  device_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  trigger_condition JSON NOT NULL,
  action_command JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_triggered_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rules_device FOREIGN KEY (device_id) REFERENCES iot_devices(device_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS device_commands (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  device_id VARCHAR(64) NOT NULL,
  user_id INT,
  source ENUM('MANUAL','AUTO') NOT NULL DEFAULT 'MANUAL',
  command JSON NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'SENT',
  note VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_commands_device_time (device_id, created_at)
) ENGINE=InnoDB;

-- 7. 农事管理
CREATE TABLE IF NOT EXISTS farming_logs (
  log_id BIGINT PRIMARY KEY AUTO_INCREMENT,
  plot_id INT NOT NULL,
  farmer_id INT NOT NULL,
  operation_type ENUM('SOWING','FERTILIZING','WEEDING','HARVESTING','PRUNING') NOT NULL,
  operation_time DATETIME NOT NULL,
  description TEXT,
  images JSON,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_logs_plot_time (plot_id, operation_time),
  CONSTRAINT fk_logs_plot FOREIGN KEY (plot_id) REFERENCES plots(plot_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS farm_tasks (
  task_id BIGINT PRIMARY KEY AUTO_INCREMENT,
  plot_id INT NOT NULL,
  title VARCHAR(120) NOT NULL,
  due_date DATETIME NOT NULL,
  status ENUM('PENDING','IN_PROGRESS','DONE') NOT NULL DEFAULT 'PENDING',
  assignee_id INT,
  note VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_plot FOREIGN KEY (plot_id) REFERENCES plots(plot_id)
) ENGINE=InnoDB;

-- 8. 审计与通知
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id INT,
  username VARCHAR(50),
  role VARCHAR(20),
  action VARCHAR(64) NOT NULL,
  target VARCHAR(128),
  detail VARCHAR(500),
  ip VARCHAR(64),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_time (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  title VARCHAR(120) NOT NULL,
  body VARCHAR(500),
  level VARCHAR(20) NOT NULL DEFAULT 'INFO',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notifications_user (user_id, is_read)
) ENGINE=InnoDB;
