-- 日常任務：專案改為可選、加入到期日與完成時間
ALTER TABLE member_personal_tasks ALTER COLUMN project_id DROP NOT NULL;
ALTER TABLE member_personal_tasks ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE member_personal_tasks ADD COLUMN IF NOT EXISTS done_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_member_personal_tasks_due ON member_personal_tasks(team_member_id, due_date);
