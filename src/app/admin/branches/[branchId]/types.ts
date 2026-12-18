export type DetailBranch = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  map_url: string | null;
  latitude: number | null;
  longitude: number | null;
  is_active: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  cash_balance: number;
  last_login: string | null;
  last_logout: string | null;
};

export type CashRow = {
  branch_id: string;
  balance: number;
};

export type RecentOrderRow = {
  order_number: number;
  status: string;
  paid: boolean;
  total_price: number;
  created_at: string;
  customer: {
    name: string;
    phone: string | null;
  } | null;
};

export type ExpenseRow = {
  id: string;
  branch_id: string;
  amount: number;
  description: string;
  created_at: string;
  updated_at: string;
};

export type EmployeeRow = {
  id: string;
  branch_id: string;
  name: string;
  matricule: string;
  salary: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ServiceRow = {
  id: string;
  branch_id: string;
  name: string;
  price: number;
  has_serial: boolean;
  serial_number: string | null;
  category_id: string | null;
  image_url: string | null;
  show_in_store: boolean;
  deleted_at: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
};

export type ServiceCategoryRow = {
  id: string;
  branch_id: string;
  name: string;
  sort_order: number;
  deleted_at: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
};

export type CashLogRow = {
  id: string;
  branch_id: string;
  amount: number;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export type AttendanceRow = {
  id: string;
  date: string;
  first_login: string;
  last_logout: string | null;
  employee: {
    name: string;
    matricule: string;
    is_active: boolean;
  } | null;
};

export type AttendancePunchRow = {
  id: string;
  punch_type: "in" | "out";
  punched_at: string;
  employee: {
    name: string;
    matricule: string;
  } | null;
};

export type CounterRow = {
  branch_id: string;
  branch_name: string;
  is_active: boolean;
  current_order_number: number;
};
export type ProductRow = {
  id: string;
  branch_id: string;
  name: string;
  price: number;
  quantity: number;
  photo_url: string | null;
  show_in_store: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
};

export type ProductSaleRow = {
  id: string;
  branch_id: string;
  employee_id: string | null;
  total_price: number;
  created_at: string;
  items: {
    id: string;
    product_name: string;
    unit_price: number;
    quantity: number;
  }[];
};
