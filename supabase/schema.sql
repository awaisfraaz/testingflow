-- TijaratFlow Supabase schema
-- Run this in the Supabase SQL Editor

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Staff users
create table users (
  id uuid primary key default uuid_generate_v4(),
  email text unique not null,
  name text not null,
  role text check (role in ('Admin','Salesperson')) not null,
  channels text[] default array['Website']::text[],
  status text check (status in ('Active','Invited','Suspended')) default 'Active',
  created_at timestamptz default now(),
  last_active timestamptz
);

-- Products & inventory
create table products (
  id uuid primary key default uuid_generate_v4(),
  sku text unique not null,
  name text not null,
  brand text not null,
  category text not null,
  compatibility text[] default '{}',
  unit text check (unit in ('piece','carton')) default 'piece',
  units_per_carton int default 1,
  cost numeric(12,2) default 0,
  price_wholesale numeric(12,2) default 0,
  price_retail numeric(12,2) default 0,
  stock_qty int default 0,
  reserved_qty int default 0,
  reorder_point int default 0,
  status text check (status in ('active','low','out','discontinued')) default 'active',
  image_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- SKU aliases (agent matching layer)
create table sku_aliases (
  id uuid primary key default uuid_generate_v4(),
  alias text not null,
  sku text references products(sku),
  source text check (source in ('manual','learned')) default 'manual',
  times_matched int default 0,
  conflict_count int default 0,
  created_at timestamptz default now()
);

-- Conversations (WhatsApp + webchat)
create table conversations (
  id uuid primary key default uuid_generate_v4(),
  channel text check (channel in ('whatsapp','webchat')) not null,
  customer_name text not null,
  customer_phone text not null,
  status text check (status in ('open','needs_approval','escalated','resolved')) default 'open',
  assigned_to uuid references users(id),
  last_message_at timestamptz default now(),
  unread_count int default 0,
  ai_active boolean default false,
  created_at timestamptz default now()
);

-- Agent runs (audit trail for research evaluation)
create table agent_runs (
  id uuid primary key default uuid_generate_v4(),
  conversation_id uuid references conversations(id),
  extracted jsonb default '{}',
  matches jsonb default '[]',
  missing_info text[] default '{}',
  clarifications_asked text[] default '{}',
  steps jsonb default '[]',
  decision text check (decision in ('ask_clarification','build_slip','handoff')),
  tokens_used int default 0,
  cost_pkr numeric(10,2) default 0,
  duration_ms int default 0,
  status text check (status in ('completed','blocked','handoff')) default 'completed',
  created_at timestamptz default now()
);

-- Electronic slips
create table slips (
  id uuid primary key default uuid_generate_v4(),
  slip_no text unique not null,
  conversation_id uuid references conversations(id),
  agent_run_id uuid references agent_runs(id),
  customer text not null,
  status text check (status in ('draft','pending_approval','sent','accepted','converted','expired','voided')) default 'draft',
  valid_until timestamptz not null,
  items jsonb default '[]',
  subtotal numeric(12,2) default 0,
  discount numeric(12,2) default 0,
  tax_pct numeric(5,2) default 0,
  tax_amount numeric(12,2) default 0,
  shipping numeric(12,2) default 0,
  total numeric(12,2) default 0,
  amount_in_words text,
  public_token text unique not null,
  created_by uuid references users(id),
  approved_by uuid references users(id),
  sent_at timestamptz,
  confidence int default 0,
  created_at timestamptz default now()
);

-- Orders (created only from accepted slips)
create table orders (
  id uuid primary key default uuid_generate_v4(),
  order_no text unique not null,
  slip_id uuid references slips(id),
  customer text not null,
  items jsonb default '[]',
  total numeric(12,2) default 0,
  payment_status text check (payment_status in ('unpaid','paid','refunded')) default 'unpaid',
  fulfillment text check (fulfillment in ('pending','packed','dispatched','delivered','cancelled')) default 'pending',
  courier text,
  tracking_no text,
  checkout_token text unique,
  paid_at timestamptz,
  placed_at timestamptz default now(),
  salesperson uuid references users(id)
);

-- Stock movements audit log
create table stock_movements (
  id uuid primary key default uuid_generate_v4(),
  sku text references products(sku),
  change_qty int not null,
  reason text not null,
  source_document text,
  user_id uuid references users(id),
  created_at timestamptz default now()
);

-- Indexes
create index idx_conversations_status on conversations(status);
create index idx_conversations_assigned on conversations(assigned_to);
create index idx_slips_status on slips(status);
create index idx_slips_public_token on slips(public_token);
create index idx_orders_status on orders(payment_status, fulfillment);
create index idx_products_status on products(status);
create index idx_agent_runs_status on agent_runs(status);

-- Row Level Security (enable and add policies as needed)
alter table users enable row level security;
alter table products enable row level security;
alter table conversations enable row level security;
alter table slips enable row level security;
alter table orders enable row level security;
