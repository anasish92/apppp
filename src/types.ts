export type OrderStatus = 'pending' | 'preparing' | 'ready';

export interface MenuItem {
  id: string;
  name: string;
  quantity: number; // Available stock (as requested: *Quantity)
  price: number; // Price in BDT (as requested: *Price(bdt))
  description: string; // Description (as requested: *Description)
  ownerId: string; // Admin UID
  createdAt: string;
}

export interface Table {
  id: string; // Unique table/QR code identifier
  tableName: string; // e.g., "Table A", "Table 4"
  ownerId: string; // Admin UID
  expiresAt: string | null; // ISO timestamp or null if permanent
  createdAt: string;
}

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  tableId: string;
  tableName: string;
  items: OrderItem[];
  totalPrice: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  ownerId: string; // Admin UID
  customerName: string;
  customerId: string; // local client customer tracking ID for order history
}
