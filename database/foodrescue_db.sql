-- =====================================================================
-- FoodRescue: AI-Powered Food Donation & Smart Matching Platform
-- MySQL 8.0 Database Schema (11 Tables)
-- Database: foodrescue_db
-- =====================================================================

CREATE DATABASE IF NOT EXISTS foodrescue_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE foodrescue_db;

-- 1. users (Authentication & Role-Based Access Control)
CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(150) NOT NULL UNIQUE,
  email VARCHAR(254) NOT NULL UNIQUE,
  password VARCHAR(128) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(20) NOT NULL DEFAULT '',
  role ENUM('donor', 'ngo', 'volunteer', 'admin') NOT NULL DEFAULT 'donor',
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_staff BOOLEAN NOT NULL DEFAULT FALSE,
  is_superuser BOOLEAN NOT NULL DEFAULT FALSE,
  date_joined DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_login DATETIME(6) NULL,
  INDEX idx_users_role (role),
  INDEX idx_users_email (email)
) ENGINE=InnoDB;

-- 2. donors (Restaurants, hotels, marriage halls, individuals)
CREATE TABLE IF NOT EXISTS donors (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  organization_name VARCHAR(200) NOT NULL,
  donor_type ENUM('restaurant', 'hotel', 'event_hall', 'caterer', 'individual') NOT NULL DEFAULT 'restaurant',
  address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL DEFAULT 'Bhubaneswar',
  pincode VARCHAR(12) NOT NULL DEFAULT '',
  latitude DECIMAL(9, 6) NULL,
  longitude DECIMAL(9, 6) NULL,
  maps_link VARCHAR(500) NOT NULL DEFAULT '',
  fssai_license VARCHAR(100) NOT NULL DEFAULT '',
  total_donations_count INT NOT NULL DEFAULT 0,
  total_packets_donated INT NOT NULL DEFAULT 0,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_donors_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_donors_city (city),
  INDEX idx_donors_coords (latitude, longitude)
) ENGINE=InnoDB;

-- 3. ngos (Charitable organisations receiving surplus food)
CREATE TABLE IF NOT EXISTS ngos (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  organization_name VARCHAR(200) NOT NULL,
  registration_number VARCHAR(100) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL DEFAULT 'Bhubaneswar',
  pincode VARCHAR(12) NOT NULL DEFAULT '',
  latitude DECIMAL(9, 6) NULL,
  longitude DECIMAL(9, 6) NULL,
  maps_link VARCHAR(500) NOT NULL DEFAULT '',
  required_quantity INT NOT NULL DEFAULT 30,
  preferred_categories JSON NOT NULL,
  serving_capacity INT NOT NULL DEFAULT 100,
  is_accepting_donations BOOLEAN NOT NULL DEFAULT TRUE,
  total_received_packets INT NOT NULL DEFAULT 0,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ngos_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_ngos_city (city),
  INDEX idx_ngos_accepting (is_accepting_donations),
  INDEX idx_ngos_coords (latitude, longitude)
) ENGINE=InnoDB;

-- 4. volunteers (Delivery agents with live GPS location)
CREATE TABLE IF NOT EXISTS volunteers (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  vehicle_type ENUM('bicycle', 'bike', 'scooter', 'car', 'van') NOT NULL DEFAULT 'bike',
  vehicle_number VARCHAR(40) NOT NULL DEFAULT '',
  city VARCHAR(100) NOT NULL DEFAULT 'Bhubaneswar',
  availability_status ENUM('available', 'busy', 'offline') NOT NULL DEFAULT 'offline',
  current_latitude DECIMAL(9, 6) NULL,
  current_longitude DECIMAL(9, 6) NULL,
  last_location_update DATETIME(6) NULL,
  is_tracking_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  completed_deliveries INT NOT NULL DEFAULT 0,
  rating DECIMAL(3, 2) NOT NULL DEFAULT 5.00,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_volunteers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_volunteers_status (availability_status),
  INDEX idx_volunteers_coords (current_latitude, current_longitude)
) ENGINE=InnoDB;

-- 5. food_donations (Surplus food posted by donors)
CREATE TABLE IF NOT EXISTS food_donations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  donor_id BIGINT NOT NULL,
  food_name VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  food_category ENUM('vegetarian', 'non_vegetarian', 'vegan', 'packaged', 'bakery', 'mixed') NOT NULL DEFAULT 'vegetarian',
  quantity_packets INT NOT NULL,
  unit_label VARCHAR(40) NOT NULL DEFAULT 'packets',
  image VARCHAR(255) NULL,
  prepared_at DATETIME(6) NOT NULL,
  safe_until DATETIME(6) NOT NULL,
  pickup_address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL DEFAULT 'Bhubaneswar',
  pincode VARCHAR(12) NOT NULL DEFAULT '',
  latitude DECIMAL(9, 6) NOT NULL,
  longitude DECIMAL(9, 6) NOT NULL,
  maps_link VARCHAR(500) NOT NULL DEFAULT '',
  status ENUM('available', 'matched', 'assigned', 'picked_up', 'delivered', 'expired', 'cancelled') NOT NULL DEFAULT 'available',
  hygiene_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_donations_donor FOREIGN KEY (donor_id) REFERENCES donors(id) ON DELETE CASCADE,
  INDEX idx_donations_status (status),
  INDEX idx_donations_safe_until (safe_until),
  INDEX idx_donations_city (city)
) ENGINE=InnoDB;

-- 6. food_requests (Requests submitted by NGOs for food donations)
CREATE TABLE IF NOT EXISTS food_requests (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  donation_id BIGINT NOT NULL,
  ngo_id BIGINT NOT NULL,
  requested_quantity INT NOT NULL,
  notes TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  delivery_latitude DECIMAL(9, 6) NULL,
  delivery_longitude DECIMAL(9, 6) NULL,
  delivery_maps_link VARCHAR(500) NOT NULL DEFAULT '',
  status ENUM('pending', 'accepted', 'rejected', 'cancelled', 'completed') NOT NULL DEFAULT 'pending',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_requests_donation FOREIGN KEY (donation_id) REFERENCES food_donations(id) ON DELETE CASCADE,
  CONSTRAINT fk_requests_ngo FOREIGN KEY (ngo_id) REFERENCES ngos(id) ON DELETE CASCADE,
  UNIQUE KEY uq_donation_ngo_request (donation_id, ngo_id),
  INDEX idx_requests_status (status)
) ENGINE=InnoDB;

-- 7. food_matches (AI Smart Matching results & score breakdowns)
CREATE TABLE IF NOT EXISTS food_matches (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  donation_id BIGINT NOT NULL,
  ngo_id BIGINT NOT NULL,
  match_score DECIMAL(5, 2) NOT NULL,
  distance_km DECIMAL(7, 2) NOT NULL,
  estimated_eta_minutes INT NOT NULL DEFAULT 15,
  quantity_fit_score DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  distance_score DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  category_score DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  urgency_score DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  rank_position INT NOT NULL DEFAULT 1,
  reason TEXT NOT NULL,
  is_selected BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_matches_donation FOREIGN KEY (donation_id) REFERENCES food_donations(id) ON DELETE CASCADE,
  CONSTRAINT fk_matches_ngo FOREIGN KEY (ngo_id) REFERENCES ngos(id) ON DELETE CASCADE,
  UNIQUE KEY uq_donation_ngo_match (donation_id, ngo_id),
  INDEX idx_matches_score (match_score DESC)
) ENGINE=InnoDB;

-- 8. deliveries (Automatic AI volunteer assignment & tracking)
CREATE TABLE IF NOT EXISTS deliveries (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  tracking_code VARCHAR(32) NOT NULL UNIQUE,
  donation_id BIGINT NOT NULL UNIQUE,
  request_id BIGINT NULL,
  ngo_id BIGINT NOT NULL,
  volunteer_id BIGINT NULL,
  pickup_address TEXT NOT NULL,
  pickup_latitude DECIMAL(9, 6) NOT NULL,
  pickup_longitude DECIMAL(9, 6) NOT NULL,
  delivery_address TEXT NOT NULL,
  delivery_latitude DECIMAL(9, 6) NOT NULL,
  delivery_longitude DECIMAL(9, 6) NOT NULL,
  delivery_maps_link VARCHAR(500) NOT NULL DEFAULT '',
  distance_to_pickup_km DECIMAL(7, 2) NULL,
  pickup_to_drop_km DECIMAL(7, 2) NULL,
  estimated_minutes INT NULL,
  assignment_method ENUM('ai_auto', 'manual_admin') NOT NULL DEFAULT 'ai_auto',
  assignment_reason TEXT NOT NULL,
  status ENUM('pending_assignment', 'assigned', 'heading_to_pickup', 'picked_up', 'in_transit', 'delivered', 'cancelled') NOT NULL DEFAULT 'pending_assignment',
  proof_image VARCHAR(255) NULL,
  assigned_at DATETIME(6) NULL,
  picked_up_at DATETIME(6) NULL,
  delivered_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_deliveries_donation FOREIGN KEY (donation_id) REFERENCES food_donations(id) ON DELETE CASCADE,
  CONSTRAINT fk_deliveries_request FOREIGN KEY (request_id) REFERENCES food_requests(id) ON DELETE SET NULL,
  CONSTRAINT fk_deliveries_ngo FOREIGN KEY (ngo_id) REFERENCES ngos(id) ON DELETE CASCADE,
  CONSTRAINT fk_deliveries_volunteer FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE SET NULL,
  INDEX idx_deliveries_status (status),
  INDEX idx_deliveries_volunteer (volunteer_id)
) ENGINE=InnoDB;

-- 9. volunteer_locations (Real-time GPS tracking history)
CREATE TABLE IF NOT EXISTS volunteer_locations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  volunteer_id BIGINT NOT NULL,
  delivery_id BIGINT NULL,
  latitude DECIMAL(9, 6) NOT NULL,
  longitude DECIMAL(9, 6) NOT NULL,
  accuracy_meters DECIMAL(7, 2) NULL,
  recorded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_vloc_volunteer FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
  CONSTRAINT fk_vloc_delivery FOREIGN KEY (delivery_id) REFERENCES deliveries(id) ON DELETE SET NULL,
  INDEX idx_vloc_volunteer_time (volunteer_id, recorded_at DESC),
  INDEX idx_vloc_delivery_time (delivery_id, recorded_at DESC)
) ENGINE=InnoDB;

-- 10. notifications (In-app alerts & expiry warnings)
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  notification_type ENUM('match', 'request', 'assignment', 'delivery', 'expiry_alert', 'verification', 'system') NOT NULL DEFAULT 'system',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  related_entity_id BIGINT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notifications_user_read (user_id, is_read)
) ENGINE=InnoDB;

-- 11. feedback (Ratings, delivery feedback, and complaints)
CREATE TABLE IF NOT EXISTS feedback (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  delivery_id BIGINT NULL,
  feedback_type ENUM('rating', 'complaint', 'suggestion') NOT NULL DEFAULT 'rating',
  rating SMALLINT NOT NULL DEFAULT 5,
  comment TEXT NOT NULL,
  admin_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_feedback_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_feedback_delivery FOREIGN KEY (delivery_id) REFERENCES deliveries(id) ON DELETE SET NULL,
  CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- Sample analytical query for MCA viva demonstration:
-- SELECT SUM(quantity_packets) AS total_meals_rescued FROM food_donations WHERE status = 'delivered';
