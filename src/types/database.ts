/**
 * Database type tree for the Supabase project.
 *
 * Generated from `supabase/migrations/*.sql` (0001–0031).
 * Re-run `npx supabase gen types typescript --local > src/types/database.ts`
 * (or the remote equivalent) after schema changes to regenerate.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          phone: string | null;
          role: Database["public"]["Enums"]["user_role"];
          settings: Json;
          is_phone_verified: boolean;
          is_active: boolean;
          last_login_at: string | null;
          organization_id: string;
          clerk_id: string | null;
          password_hash: string | null;
          email: string | null;
          branch_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          full_name?: string;
          phone?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          settings?: Json;
          is_phone_verified?: boolean;
          is_active?: boolean;
          last_login_at?: string | null;
          organization_id?: string;
          clerk_id?: string | null;
          password_hash?: string | null;
          email?: string | null;
          branch_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          phone?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          settings?: Json;
          is_phone_verified?: boolean;
          is_active?: boolean;
          last_login_at?: string | null;
          organization_id?: string;
          clerk_id?: string | null;
          password_hash?: string | null;
          email?: string | null;
          branch_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      login_codes: {
        Row: {
          id: string;
          user_id: string;
          email: string;
          code_salt: string;
          code_hash: string;
          expires_at: string;
          attempts: number;
          verified_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          email: string;
          code_salt: string;
          code_hash: string;
          expires_at?: string;
          attempts?: number;
          verified_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          email?: string;
          code_salt?: string;
          code_hash?: string;
          expires_at?: string;
          attempts?: number;
          verified_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "login_codes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          id: string;
          name: string;
          email: string;
          phone: string | null;
          address: string | null;
          map_url: string | null;
          latitude: number | null;
          longitude: number | null;
          is_active: boolean;
          cash_balance: number;
          deleted_at: string | null;
          is_deleted: boolean;
          last_login: string | null;
          last_logout: string | null;
          timezone: string;
          organization_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          email: string;
          phone?: string | null;
          address?: string | null;
          map_url?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          is_active?: boolean;
          cash_balance?: number;
          deleted_at?: string | null;
          last_login?: string | null;
          last_logout?: string | null;
          timezone?: string;
          organization_id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          email?: string;
          phone?: string | null;
          address?: string | null;
          map_url?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          is_active?: boolean;
          cash_balance?: number;
          deleted_at?: string | null;
          last_login?: string | null;
          last_logout?: string | null;
          timezone?: string;
          organization_id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      branch_order_counters: {
        Row: {
          id: string;
          branch_id: string;
          current_order_number: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          current_order_number?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          current_order_number?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branch_order_counters_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      branch_order_counter_audit: {
        Row: {
          id: string;
          branch_id: string;
          previous_value: number;
          new_value: number;
          changed_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          previous_value: number;
          new_value: number;
          changed_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          previous_value?: number;
          new_value?: number;
          changed_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branch_order_counter_audit_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "branch_order_counter_audit_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"],
          },
        ];
      };
      expenses: {
        Row: {
          id: string;
          branch_id: string;
          amount: number;
          description: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          amount: number;
          description?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          amount?: number;
          description?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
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
        Insert: {
          id?: string;
          branch_id: string;
          name: string;
          price?: number;
          quantity?: number;
          photo_url?: string | null;
          show_in_store?: boolean;
          is_deleted?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          name?: string;
          price?: number;
          quantity?: number;
          photo_url?: string | null;
          show_in_store?: boolean;
          is_deleted?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      product_sales: {
        Row: {
          id: string;
          branch_id: string;
          employee_id: string | null;
          total_price: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          employee_id?: string | null;
          total_price?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          employee_id?: string | null;
          total_price?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_sales_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      product_sale_items: {
        Row: {
          id: string;
          sale_id: string;
          product_id: string | null;
          product_name: string;
          unit_price: number;
          quantity: number;
        };
        Insert: {
          id?: string;
          sale_id: string;
          product_id?: string | null;
          product_name: string;
          unit_price: number;
          quantity: number;
        };
        Update: {
          id?: string;
          sale_id?: string;
          product_id?: string | null;
          product_name?: string;
          unit_price?: number;
          quantity?: number;
        };
        Relationships: [
          {
            foreignKeyName: "product_sale_items_sale_id_fkey";
            columns: ["sale_id"];
            isOneToOne: false;
            referencedRelation: "product_sales";
            referencedColumns: ["id"];
          },
        ];
      };
      employees: {
        Row: {
          id: string;
          branch_id: string;
          name: string;
          matricule: string;
          salary: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          name: string;
          matricule: string;
          salary?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          name?: string;
          matricule?: string;
          salary?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employees_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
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
        Insert: {
          id?: string;
          branch_id: string;
          name: string;
          price?: number;
          has_serial?: boolean;
          serial_number?: string | null;
          category_id?: string | null;
          image_url?: string | null;
          show_in_store?: boolean;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          name?: string;
          price?: number;
          has_serial?: boolean;
          serial_number?: string | null;
          category_id?: string | null;
          image_url?: string | null;
          show_in_store?: boolean;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "services_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "services_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "service_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      service_categories: {
        Row: {
          id: string;
          branch_id: string;
          name: string;
          sort_order: number;
          deleted_at: string | null;
          is_deleted: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          name: string;
          sort_order?: number;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          name?: string;
          sort_order?: number;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_categories_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      branch_cash: {
        Row: {
          id: string;
          branch_id: string;
          balance: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          balance?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          balance?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branch_cash_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      branch_cash_log: {
        Row: {
          id: string;
          branch_id: string;
          amount: number;
          note: string | null;
          created_by: string | null;
          order_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          amount: number;
          note?: string | null;
          created_by?: string | null;
          order_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          amount?: number;
          note?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branch_cash_log_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "branch_cash_log_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance: {
        Row: {
          id: string;
          date: string;
          branch_id: string;
          employee_id: string;
          first_login: string;
          last_logout: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          date: string;
          branch_id: string;
          employee_id: string;
          first_login: string;
          last_logout?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          date?: string;
          branch_id?: string;
          employee_id?: string;
          first_login?: string;
          last_logout?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance_punches: {
        Row: {
          id: string;
          branch_id: string;
          employee_id: string;
          punch_type: Database["public"]["Enums"]["attendance_punch_type"];
          punched_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          employee_id: string;
          punch_type: Database["public"]["Enums"]["attendance_punch_type"];
          punched_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          employee_id?: string;
          punch_type?: Database["public"]["Enums"]["attendance_punch_type"];
          punched_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_punches_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_punches_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"];
          },
        ];
      };
      branch_user_access: {
        Row: {
          branch_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          branch_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          branch_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branch_user_access_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "branch_user_access_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: {
          id: string;
          branch_id: string;
          name: string;
          phone: string | null;
          customer_number: number;
          deleted_at: string | null;
          is_deleted: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          name: string;
          phone?: string | null;
          customer_number?: number;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          name?: string;
          phone?: string | null;
          customer_number?: number;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customers_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          id: string;
          order_number: number;
          branch_id: string;
          customer_id: string | null;
          employee_id: string | null;
          status: string;
          paid: boolean;
          paid_at: string | null;
          payment_method: string | null;
          delivery: boolean;
          delivery_price: number;
          delivery_address: string | null;
          pickup_address: string | null;
          pickup_lat: number | null;
          pickup_lng: number | null;
          delivery_lat: number | null;
          delivery_lng: number | null;
          pickup_at: string | null;
          subtotal: number;
          total_price: number;
          created_at: string;
          updated_at: string;
          completed_at: string | null;
          customer_warned_at: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          is_deleted: boolean;
          organization_id: string;
          source: string;
          customer_note: string | null;
        };
        Insert: {
          id?: string;
          order_number: number;
          branch_id: string;
          customer_id?: string | null;
          employee_id?: string | null;
          status?: string;
          paid?: boolean;
          paid_at?: string | null;
          payment_method?: string | null;
          delivery?: boolean;
          delivery_price?: number;
          delivery_address?: string | null;
          pickup_address?: string | null;
          pickup_lat?: number | null;
          pickup_lng?: number | null;
          delivery_lat?: number | null;
          delivery_lng?: number | null;
          pickup_at?: string | null;
          subtotal?: number;
          total_price?: number;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
          customer_warned_at?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          organization_id?: string;
          source?: string;
          customer_note?: string | null;
        };
        Update: {
          id?: string;
          order_number?: number;
          branch_id?: string;
          customer_id?: string | null;
          employee_id?: string | null;
          status?: string;
          paid?: boolean;
          paid_at?: string | null;
          payment_method?: string | null;
          delivery?: boolean;
          delivery_price?: number;
          delivery_address?: string | null;
          pickup_address?: string | null;
          pickup_lat?: number | null;
          pickup_lng?: number | null;
          delivery_lat?: number | null;
          delivery_lng?: number | null;
          pickup_at?: string | null;
          subtotal?: number;
          total_price?: number;
          updated_at?: string;
          completed_at?: string | null;
          customer_warned_at?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          organization_id?: string;
          source?: string;
          customer_note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "orders_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "orders_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id"],
          },
        ];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          service_id: string;
          service_name: string;
          unit_price: number;
          quantity: number;
          serial_number: number | null;
          basket_numbers: string[] | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          service_id: string;
          service_name: string;
          unit_price: number;
          quantity: number;
          serial_number?: number | null;
          basket_numbers?: string[] | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string;
          service_id?: string;
          service_name?: string;
          unit_price?: number;
          quantity?: number;
          serial_number?: number | null;
          basket_numbers?: string[] | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "order_items_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"],
          },
        ];
      };
      basket_occupied: {
        Row: {
          id: string;
          branch_id: string;
          basket_number: string;
          order_item_id: string;
          occupied_at: string;
        };
        Insert: {
          id?: string;
          branch_id: string;
          basket_number: string;
          order_item_id: string;
          occupied_at?: string;
        };
        Update: {
          id?: string;
          branch_id?: string;
          basket_number?: string;
          order_item_id?: string;
          occupied_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "basket_occupied_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "basket_occupied_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"],
          },
        ];
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          subscription_status: string;
          plan_id: string | null;
          trial_ends_at: string | null;
          current_period_start: string | null;
          current_period_end: string | null;
          grace_ends_at: string | null;
          billing_currency: string;
          pending_plan_id: string | null;
          pending_plan_effective_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          subscription_status?: string;
          plan_id?: string | null;
          trial_ends_at?: string | null;
          current_period_start?: string | null;
          current_period_end?: string | null;
          grace_ends_at?: string | null;
          billing_currency?: string;
          pending_plan_id?: string | null;
          pending_plan_effective_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          subscription_status?: string;
          plan_id?: string | null;
          trial_ends_at?: string | null;
          current_period_start?: string | null;
          current_period_end?: string | null;
          grace_ends_at?: string | null;
          billing_currency?: string;
          pending_plan_id?: string | null;
          pending_plan_effective_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organizations_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"],
          },
        ];
      };
      plans: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          price: number;
          currency: string;
          features: string[];
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name: string;
          description?: string | null;
          price?: number;
          currency?: string;
          features?: string[];
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          price?: number;
          currency?: string;
          features?: string[];
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      organization_features: {
        Row: {
          organization_id: string;
          feature_key: string;
          enabled: boolean;
          updated_at: string;
        };
        Insert: {
          organization_id: string;
          feature_key: string;
          enabled?: boolean;
          updated_at?: string;
        };
        Update: {
          organization_id?: string;
          feature_key?: string;
          enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_features_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"],
          },
        ];
      };
      billing_payments: {
        Row: {
          id: string;
          organization_id: string;
          plan_id: string;
          status: "pending" | "completed" | "failed" | "refunded";
          payment_method: "paypal" | "card";
          amount_mad: number;
          amount_usd: number;
          fx_rate: number;
          paypal_order_id: string | null;
          paypal_capture_id: string | null;
          paypal_payer_id: string | null;
          paypal_status: string | null;
          period_start: string | null;
          period_end: string | null;
          failure_reason: string | null;
          created_by: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          plan_id: string;
          status?: "pending" | "completed" | "failed" | "refunded";
          payment_method?: "paypal" | "card";
          amount_mad: number;
          amount_usd: number;
          fx_rate: number;
          paypal_order_id?: string | null;
          paypal_capture_id?: string | null;
          paypal_payer_id?: string | null;
          paypal_status?: string | null;
          period_start?: string | null;
          period_end?: string | null;
          failure_reason?: string | null;
          created_by?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          plan_id?: string;
          status?: "pending" | "completed" | "failed" | "refunded";
          payment_method?: "paypal" | "card";
          amount_mad?: number;
          amount_usd?: number;
          fx_rate?: number;
          paypal_order_id?: string | null;
          paypal_capture_id?: string | null;
          paypal_payer_id?: string | null;
          paypal_status?: string | null;
          period_start?: string | null;
          period_end?: string | null;
          failure_reason?: string | null;
          created_by?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "billing_payments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "billing_payments_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      paypal_webhook_events: {
        Row: {
          event_id: string;
          event_type: string;
          resource_id: string | null;
          payload: Json;
          status: "received" | "processed" | "failed" | "ignored";
          error: string | null;
          received_at: string;
          processed_at: string | null;
        };
        Insert: {
          event_id: string;
          event_type: string;
          resource_id?: string | null;
          payload: Json;
          status?: "received" | "processed" | "failed" | "ignored";
          error?: string | null;
          received_at?: string;
          processed_at?: string | null;
        };
        Update: {
          event_id?: string;
          event_type?: string;
          resource_id?: string | null;
          payload?: Json;
          status?: "received" | "processed" | "failed" | "ignored";
          error?: string | null;
          received_at?: string;
          processed_at?: string | null;
        };
        Relationships: [];
      };
      billing_audit_log: {
        Row: {
          id: string;
          organization_id: string | null;
          actor_profile_id: string | null;
          actor_role: string | null;
          action: string;
          before: Json | null;
          after: Json | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id?: string | null;
          actor_profile_id?: string | null;
          actor_role?: string | null;
          action: string;
          before?: Json | null;
          after?: Json | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string | null;
          actor_profile_id?: string | null;
          actor_role?: string | null;
          action?: string;
          before?: Json | null;
          after?: Json | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "billing_audit_log_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      subscriptions: {
        Row: {
          id: string;
          organization_id: string;
          plan_id: string;
          status: string;
          start_date: string;
          end_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          plan_id: string;
          status?: string;
          start_date?: string;
          end_date?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          plan_id?: string;
          status?: string;
          start_date?: string;
          end_date?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"],
          },
        ];
      };
      store_settings: {
        Row: {
          organization_id: string;
          is_published: boolean;
          display_name: string | null;
          tagline: string | null;
          description: string | null;
          logo_url: string | null;
          cover_url: string | null;
          phone: string | null;
          whatsapp: string | null;
          address: string | null;
          city: string | null;
          opening_hours: string | null;
          default_branch_id: string | null;
          offers_delivery: boolean;
          delivery_fee: number;
          min_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          organization_id: string;
          is_published?: boolean;
          display_name?: string | null;
          tagline?: string | null;
          description?: string | null;
          logo_url?: string | null;
          cover_url?: string | null;
          phone?: string | null;
          whatsapp?: string | null;
          address?: string | null;
          city?: string | null;
          opening_hours?: string | null;
          default_branch_id?: string | null;
          offers_delivery?: boolean;
          delivery_fee?: number;
          min_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          organization_id?: string;
          is_published?: boolean;
          display_name?: string | null;
          tagline?: string | null;
          description?: string | null;
          logo_url?: string | null;
          cover_url?: string | null;
          phone?: string | null;
          whatsapp?: string | null;
          address?: string | null;
          city?: string | null;
          opening_hours?: string | null;
          default_branch_id?: string | null;
          offers_delivery?: boolean;
          delivery_fee?: number;
          min_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "store_settings_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"],
          },
          {
            foreignKeyName: "store_settings_default_branch_id_fkey";
            columns: ["default_branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"],
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      complete_billing_payment: {
        Args: {
          p_payment_id: string;
          p_capture_id: string;
          p_payer_id?: string | null;
          p_paypal_status?: string | null;
          p_audit_actor?: string | null;
        };
        Returns: Json;
      };
      verify_login_code: {
        Args: { p_user_id: string; p_code: string };
        Returns: Json;
      };
      is_super_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      branch_check_in: {
        Args: { p_branch_id: string; p_employee_id: string };
        Returns: Json;
      };
      branch_check_out: {
        Args: { p_branch_id: string; p_employee_id: string };
        Returns: Json;
      };
      next_branch_order_number: {
        Args: { p_branch_id: string };
        Returns: number;
      };
      create_order_with_cash: {
        Args: {
          p_branch_id: string;
          p_order_number: number;
          p_customer_id?: string | null;
          p_employee_id?: string | null;
          p_status: string;
          p_paid: boolean;
          p_payment_method: string;
          p_delivery: boolean;
          p_delivery_price: number;
          p_delivery_address?: string | null;
          p_subtotal: number;
          p_total_price: number;
          p_user_id: string;
          p_items: Json;
        };
        Returns: string;
      };
      update_order_with_cash: {
        Args: {
          p_order_id: string;
          p_branch_id: string;
          p_customer_id?: string | null;
          p_employee_id?: string | null;
          p_status: string;
          p_paid: boolean;
          p_payment_method: string;
          p_delivery: boolean;
          p_delivery_price: number;
          p_delivery_address?: string | null;
          p_subtotal: number;
          p_total_price: number;
          p_user_id: string;
          p_items: Json;
        };
        Returns: Record<string, never>;
      };
      mark_order_paid: {
        Args: { p_order_id: string; p_user_id: string };
        Returns: number;
      };
      finish_order: {
        Args: { p_order_id: string; p_user_id: string };
        Returns: number;
      };
      soft_delete_order: {
        Args: { p_order_id: string; p_user_id: string };
        Returns: Record<string, never>;
      };
      increase_order_counter: {
        Args: { p_branch_id: string; p_new_value: number };
        Returns: Json;
      };
      is_accountant: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      has_financial_access: {
        Args: { p_branch_id: string };
        Returns: boolean;
      };
      get_branch_finance_summary: {
        Args: { p_branch_id?: string };
        Returns: Json;
      };
      get_finance_report: {
        Args: {
          p_branch_id?: string;
          p_from?: string;
          p_to?: string;
          p_interval?: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      user_role: "super_admin" | "admin" | "accountant" | "branch_employee";
      attendance_punch_type: "in" | "out";
    };
    CompositeTypes: Record<string, never>;
  };
};