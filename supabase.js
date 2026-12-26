
import { createClient } from
  'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://smjniwukhxxdsmqctouh.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_m9dpCW4v7-n3zuFM9CittQ_lDiwHLBa';

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);
