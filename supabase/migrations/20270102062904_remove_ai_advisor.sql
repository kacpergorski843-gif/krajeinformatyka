-- Remove the retired AI Advisor feature.
-- Production verification before deployment: both tables contained zero rows.
drop table if exists public.ai_advisor_conversations;
drop table if exists public.ai_advisor_memory;

notify pgrst, 'reload schema';
