CREATE TRIGGER IF NOT EXISTS `update_User_updatedAt`
AFTER UPDATE ON `User`
FOR EACH ROW
BEGIN
  UPDATE `User` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_Warehouse_updatedAt`
AFTER UPDATE ON `Warehouse`
FOR EACH ROW
BEGIN
  UPDATE `Warehouse` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_Agent_updatedAt`
AFTER UPDATE ON `Agent`
FOR EACH ROW
BEGIN
  UPDATE `Agent` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_Client_updatedAt`
AFTER UPDATE ON `Client`
FOR EACH ROW
BEGIN
  UPDATE `Client` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_Vendor_updatedAt`
AFTER UPDATE ON `Vendor`
FOR EACH ROW
BEGIN
  UPDATE `Vendor` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_VendorOnWarehouse_updatedAt`
AFTER UPDATE ON `VendorOnWarehouse`
FOR EACH ROW
BEGIN
  UPDATE `VendorOnWarehouse` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_Product_updatedAt`
AFTER UPDATE ON `Product`
FOR EACH ROW
BEGIN
  UPDATE `Product` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_Inventory_updatedAt`
AFTER UPDATE ON `Inventory`
FOR EACH ROW
BEGIN
  UPDATE `Inventory` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_DeliveryOrder_updatedAt`
AFTER UPDATE ON `DeliveryOrder`
FOR EACH ROW
BEGIN
  UPDATE `DeliveryOrder` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `update_Remittance_updatedAt`
AFTER UPDATE ON `Remittance`
FOR EACH ROW
BEGIN
  UPDATE `Remittance` SET `updatedAt` = CURRENT_TIMESTAMP WHERE `id` = OLD.`id`;
END;
