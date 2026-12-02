CREATE TABLE `Agent` (
	`id` text PRIMARY KEY NOT NULL,
	`fullName` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`warehouseId` text NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`warehouseId`) REFERENCES `Warehouse`(`id`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `Agent_email_unique` ON `Agent` (`email`);--> statement-breakpoint
CREATE TABLE `Client` (
	`id` text PRIMARY KEY NOT NULL,
	`fullName` text NOT NULL,
	`phone` text NOT NULL,
	`email` text,
	`address` text,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `DeliveryOrderProduct` (
	`id` text PRIMARY KEY NOT NULL,
	`orderId` text NOT NULL,
	`productId` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`orderId`) REFERENCES `DeliveryOrder`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `DeliveryOrder` (
	`id` text PRIMARY KEY NOT NULL,
	`vendorId` text,
	`clientId` text,
	`agentId` text,
	`warehouseId` text,
	`serviceCharge` real DEFAULT 0 NOT NULL,
	`amountReceived` real DEFAULT 0 NOT NULL,
	`pickupContactName` text,
	`pickupContactPhone` text,
	`pickupInstructions` text,
	`deliveryContactName` text,
	`deliveryContactPhone` text,
	`deliveryContactEmail` text,
	`deliveryInstructions` text,
	`deliveryAddress` text,
	`collectPayment` integer DEFAULT 0 NOT NULL,
	`additionalCharge` real DEFAULT 0,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON UPDATE cascade ON DELETE set null,
	FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON UPDATE cascade ON DELETE cascade,
	FOREIGN KEY (`agentId`) REFERENCES `Agent`(`id`) ON UPDATE cascade ON DELETE set null,
	FOREIGN KEY (`warehouseId`) REFERENCES `Warehouse`(`id`) ON UPDATE cascade ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `Expense` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`description` text,
	`amount` real NOT NULL,
	`createdAt` text DEFAULT (datetime('now'))
);
--> statement-breakpoint
CREATE TABLE `Inventory` (
	`id` text PRIMARY KEY NOT NULL,
	`vendorId` text NOT NULL,
	`warehouseId` text NOT NULL,
	`productId` text NOT NULL,
	`quantity` integer DEFAULT 0 NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`warehouseId`) REFERENCES `Warehouse`(`id`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON UPDATE cascade ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `Inventory_vendorId_warehouseId_productId_unique` ON `Inventory` (`vendorId`,`warehouseId`,`productId`);--> statement-breakpoint
CREATE TABLE `Product` (
	`id` text PRIMARY KEY NOT NULL,
	`vendorId` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`price` real NOT NULL,
	`sku` text,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON UPDATE cascade ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `Product_sku_unique` ON `Product` (`sku`);--> statement-breakpoint
CREATE TABLE `RemittanceOrder` (
	`id` text PRIMARY KEY NOT NULL,
	`remittanceId` text NOT NULL,
	`orderId` text NOT NULL,
	`amountCharged` real NOT NULL,
	`receivedAmount` real DEFAULT 0 NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`remittanceId`) REFERENCES `Remittance`(`id`) ON UPDATE cascade ON DELETE cascade,
	FOREIGN KEY (`orderId`) REFERENCES `DeliveryOrder`(`id`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `RemittancePayment` (
	`id` text PRIMARY KEY NOT NULL,
	`vendorId` text,
	`remittanceId` text NOT NULL,
	`amount` real NOT NULL,
	`method` text,
	`reference` text,
	`notes` text,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON UPDATE cascade ON DELETE cascade,
	FOREIGN KEY (`remittanceId`) REFERENCES `Remittance`(`id`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `Remittance` (
	`id` text PRIMARY KEY NOT NULL,
	`vendorId` text,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `StockTransferLog` (
	`id` text PRIMARY KEY NOT NULL,
	`productId` text NOT NULL,
	`fromWarehouseId` text NOT NULL,
	`toWarehouseId` text NOT NULL,
	`quantity` integer NOT NULL,
	`note` text,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`fromWarehouseId`) REFERENCES `Warehouse`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`toWarehouseId`) REFERENCES `Warehouse`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `User` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `User_email_unique` ON `User` (`email`);--> statement-breakpoint
CREATE TABLE `VendorOnWarehouse` (
	`id` text PRIMARY KEY NOT NULL,
	`vendorId` text NOT NULL,
	`warehouseId` text NOT NULL,
	`contractStart` text,
	`contractEnd` text,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON UPDATE cascade ON DELETE cascade,
	FOREIGN KEY (`warehouseId`) REFERENCES `Warehouse`(`id`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `VendorOnWarehouse_vendorId_warehouseId_unique` ON `VendorOnWarehouse` (`vendorId`,`warehouseId`);--> statement-breakpoint
CREATE TABLE `Vendor` (
	`id` text PRIMARY KEY NOT NULL,
	`companyName` text NOT NULL,
	`contactName` text,
	`phone` text,
	`email` text,
	`address` text,
	`status` text DEFAULT 'active' NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `Vendor_email_unique` ON `Vendor` (`email`);--> statement-breakpoint
CREATE TABLE `Warehouse` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`location` text NOT NULL,
	`capacity` integer NOT NULL,
	`description` text,
	`items` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`createdAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updatedAt` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
