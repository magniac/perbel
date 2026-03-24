-- Perbel: Perpetual Belief Market Platform — Database Schema

-- Users table (extends Supabase auth.users)
CREATE TABLE users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  usdc_balance numeric DEFAULT 0 NOT NULL CHECK (usdc_balance >= 0),
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Markets
CREATE TABLE markets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_address text,
  question text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'paused')),
  proposal_id integer,
  proposed_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Trades
CREATE TABLE trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid REFERENCES markets(id) NOT NULL,
  user_id uuid REFERENCES users(id) NOT NULL,
  side text NOT NULL CHECK (side IN ('yes', 'no')),
  action text NOT NULL CHECK (action IN ('buy', 'sell')),
  shares numeric NOT NULL,
  usdc_amount numeric NOT NULL,
  tx_hash text,
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Holdings (composite primary key)
CREATE TABLE holdings (
  user_id uuid REFERENCES users(id) NOT NULL,
  market_id uuid REFERENCES markets(id) NOT NULL,
  yes_shares numeric DEFAULT 0 NOT NULL,
  no_shares numeric DEFAULT 0 NOT NULL,
  PRIMARY KEY (user_id, market_id)
);

-- Price snapshots for charting
CREATE TABLE price_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id uuid REFERENCES markets(id) NOT NULL,
  yes_price numeric NOT NULL,
  no_price numeric NOT NULL,
  recorded_at timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX idx_price_snapshots_market_time ON price_snapshots (market_id, recorded_at);
CREATE INDEX idx_trades_market ON trades (market_id, created_at);
CREATE INDEX idx_trades_user ON trades (user_id, created_at);
CREATE INDEX idx_markets_status ON markets (status);

-- Faucet rate limiting
CREATE TABLE faucet_claims (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  last_claimed_at timestamptz DEFAULT now() NOT NULL
);

-- RLS Policies
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE markets ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE holdings ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE faucet_claims ENABLE ROW LEVEL SECURITY;

-- Users can read their own row
CREATE POLICY "Users can read own data" ON users
  FOR SELECT USING (auth.uid() = id);

-- Markets are publicly readable
CREATE POLICY "Anyone can read active markets" ON markets
  FOR SELECT USING (status = 'active');

CREATE POLICY "Users can read own proposals" ON markets
  FOR SELECT USING (proposed_by = auth.uid());

-- Trades: users can read their own
CREATE POLICY "Users can read own trades" ON trades
  FOR SELECT USING (user_id = auth.uid());

-- Holdings: users can read their own
CREATE POLICY "Users can read own holdings" ON holdings
  FOR SELECT USING (user_id = auth.uid());

-- Price snapshots are publicly readable
CREATE POLICY "Anyone can read price snapshots" ON price_snapshots
  FOR SELECT USING (true);

-- Faucet claims: users can read their own
CREATE POLICY "Users can read own faucet claims" ON faucet_claims
  FOR SELECT USING (user_id = auth.uid());

-- Service role bypasses RLS for all write operations (API routes use service role key)
