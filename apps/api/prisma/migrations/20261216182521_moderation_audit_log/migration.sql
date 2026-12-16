-- CreateEnum
CREATE TYPE "moderation_action" AS ENUM ('verify');

-- CreateEnum
CREATE TYPE "audit_outcome" AS ENUM ('requested', 'completed', 'failed');

-- CreateTable
CREATE TABLE "moderation_audit_log" (
    "id" BIGSERIAL NOT NULL,
    "correlation_id" UUID NOT NULL,
    "target_id" VARCHAR(64) NOT NULL,
    "target_type" VARCHAR(20) NOT NULL,
    "action" "moderation_action" NOT NULL,
    "outcome" "audit_outcome" NOT NULL,
    "actor_uid" VARCHAR(128) NOT NULL,
    "reason" VARCHAR(300),
    "action_timestamp" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "moderation_audit_log_target_id_action_timestamp_idx" ON "moderation_audit_log"("target_id", "action_timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "moderation_audit_log_correlation_id_outcome_key" ON "moderation_audit_log"("correlation_id", "outcome");

-- Append-only ở tầng database: Prisma không mô tả được trigger nên phần này viết tay.
-- Chặn cả SQL thô và mọi client khác, không chỉ code của app.
CREATE FUNCTION "reject_audit_log_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- Giữ SQLSTATE mặc định (P0001): mã 23xxx bị Prisma dịch thành "Foreign key constraint violated".
  RAISE EXCEPTION 'moderation_audit_log is append-only: % is not allowed', TG_OP;
END;
$$;

CREATE TRIGGER "moderation_audit_log_no_update_delete"
  BEFORE UPDATE OR DELETE ON "moderation_audit_log"
  FOR EACH ROW EXECUTE FUNCTION "reject_audit_log_change"();

-- TRUNCATE không kích hoạt trigger theo dòng nên cần trigger riêng ở mức câu lệnh.
CREATE TRIGGER "moderation_audit_log_no_truncate"
  BEFORE TRUNCATE ON "moderation_audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION "reject_audit_log_change"();

-- Mỗi lần kiểm duyệt có tối đa MỘT kết quả: completed hoặc failed, không thể có cả hai.
CREATE UNIQUE INDEX "moderation_audit_log_one_result_key"
  ON "moderation_audit_log"("correlation_id") WHERE "outcome" <> 'requested';
