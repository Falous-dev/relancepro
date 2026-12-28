export interface Account {
  id: string;
  email: string;
  business_name: string;
  google_review_url: string;
  email_signature: string;
  timezone: string;
  review_delay_days: 1 | 2;
  created_at: string;
}

export type FollowupType = 'review' | 'quote';

export type FollowupStatus =
  | 'pending'
  | 'sent'
  | 'accepted'
  | 'refused'
  | 'stopped'
  | 'unsubscribed'
  | 'completed';

export interface Followup {
  id: string;
  account_id: string;
  type: FollowupType;
  first_name: string;
  email: string;
  amount_cents: number | null;
  reference_date: string;
  status: FollowupStatus;
  step: number;
  next_send_at: string | null;
  last_sent_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  tracking_token: string;
  unsubscribe_token: string;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  sent: number;
  engaged: number;
  to_follow_up: number;
  total: number;
}

export type TemplateKey =
  | 'review_initial'
  | 'review_reminder'
  | 'quote_reminder_1'
  | 'quote_reminder_2';

export interface EmailTemplate {
  key: TemplateKey;
  label: string;
  description: string;
  subject: string;
  body: string;
  updated_at: string | null;
}

export interface EmailLog {
  id: string;
  followup_id: string;
  template_key: string;
  recipient_email: string;
  subject: string;
  provider: string;
  status: 'sent' | 'failed';
  error_message: string | null;
  sent_at: string;
}

export interface PublicTokenInfo {
  type: FollowupType;
  first_name: string;
  business_name: string;
  status: FollowupStatus;
  amount_cents: number | null;
  google_review_url: string;
}
