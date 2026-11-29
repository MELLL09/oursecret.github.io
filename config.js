// Safe to publish: the publishable key is guarded by the database rules (RLS).
// NEVER put the secret key (sb_secret_...) in this file.
const SUPABASE_URL = "https://thhwbaamjijbkdczyjjm.supabase.co";
const SUPABASE_KEY = "sb_publishable_wM0R-EtSGTTkeBwUG4dbmA_1vA8VELz";

// One shared account for both of us. The site only shows a passcode box.
// The passcode is this account's password in Supabase (Authentication -> Users, min 6 characters).
// The email is only a login name. It can be made up. Visitors never see or type it.
const PARTNER_EMAILS = ["abangfamily161509@gmail.com"];
