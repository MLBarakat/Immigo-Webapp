
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "active_user_sessions": {
                  Row: {
                    "created_at": string,"device_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"device_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"device_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"daily_progress_reports": {
                  Row: {
                    "created_at": string,"date": string,"embedding": string | null,"id": string,"report_facts": Json | null,"report_markdown": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date"?: string,"embedding"?: string | null,"id"?: string,"report_facts"?: Json | null,"report_markdown": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"embedding"?: string | null,"id"?: string,"report_facts"?: Json | null,"report_markdown"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"feedback": {
                  Row: {
                    "app_version": string | null,"category": string,"created_at": string,"email": string | null,"id": string,"include_diagnostics": boolean,"locale": string | null,"message": string,"status": string,"updated_at": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"category": string,"created_at"?: string,"email"?: string | null,"id"?: string,"include_diagnostics"?: boolean,"locale"?: string | null,"message": string,"status"?: string,"updated_at"?: string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "app_version"?: string | null,"category"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"include_diagnostics"?: boolean,"locale"?: string | null,"message"?: string,"status"?: string,"updated_at"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"graded_answers": {
                  Row: {
                    "activity_id": string | null,"answer_client_message_ids": (string)[],"attempt_number": number | null,"confidence": number | null,"created_at": string,"id": string,"input_method": string | null,"item_id": string,"reasked": boolean | null,"session_id": string | null,"simulation_mode": string,"test_version": string,"updated_at": string,"used_hint": boolean,"user_id": string,"verdict": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_id"?: string | null,"answer_client_message_ids"?: (string)[],"attempt_number"?: number | null,"confidence"?: number | null,"created_at"?: string,"id"?: string,"input_method"?: string | null,"item_id": string,"reasked"?: boolean | null,"session_id"?: string | null,"simulation_mode"?: string,"test_version"?: string,"updated_at"?: string,"used_hint"?: boolean,"user_id": string,"verdict": string
                  }
                  Update: {
                    "activity_id"?: string | null,"answer_client_message_ids"?: (string)[],"attempt_number"?: number | null,"confidence"?: number | null,"created_at"?: string,"id"?: string,"input_method"?: string | null,"item_id"?: string,"reasked"?: boolean | null,"session_id"?: string | null,"simulation_mode"?: string,"test_version"?: string,"updated_at"?: string,"used_hint"?: boolean,"user_id"?: string,"verdict"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "graded_answers_activity_id_fkey"
      columns: ["activity_id"]
isOneToOne: false
      referencedRelation: "learning_activities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "graded_answers_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"learner_progress_snapshots": {
                  Row: {
                    "coverage": number,"created_at": string,"engine_version": string,"id": string,"mastered_items": number,"plan": NonNullable<Json>,"pool_kind": string,"pool_size": number,"primary_action_type": string,"readiness": number | null,"readiness_high": number | null,"readiness_low": number | null,"stage": string,"test_version": string,"trigger": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coverage": number,"created_at"?: string,"engine_version": string,"id"?: string,"mastered_items": number,"plan": NonNullable<Json>,"pool_kind": string,"pool_size": number,"primary_action_type": string,"readiness"?: number | null,"readiness_high"?: number | null,"readiness_low"?: number | null,"stage": string,"test_version": string,"trigger": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "coverage"?: number,"created_at"?: string,"engine_version"?: string,"id"?: string,"mastered_items"?: number,"plan"?: NonNullable<Json>,"pool_kind"?: string,"pool_size"?: number,"primary_action_type"?: string,"readiness"?: number | null,"readiness_high"?: number | null,"readiness_low"?: number | null,"stage"?: string,"test_version"?: string,"trigger"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"learning_activities": {
                  Row: {
                    "created_at": string,"ended_at": string | null,"exam_id": string | null,"focus_category_ids": (string)[],"id": string,"last_activity_at": string,"mode": string,"outcome": string | null,"session_id": string | null,"set_reason": string | null,"set_size": number | null,"started_at": string,"summary_shown_at": string | null,"test_version": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ended_at"?: string | null,"exam_id"?: string | null,"focus_category_ids"?: (string)[],"id"?: string,"last_activity_at"?: string,"mode": string,"outcome"?: string | null,"session_id"?: string | null,"set_reason"?: string | null,"set_size"?: number | null,"started_at"?: string,"summary_shown_at"?: string | null,"test_version": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"ended_at"?: string | null,"exam_id"?: string | null,"focus_category_ids"?: (string)[],"id"?: string,"last_activity_at"?: string,"mode"?: string,"outcome"?: string | null,"session_id"?: string | null,"set_reason"?: string | null,"set_size"?: number | null,"started_at"?: string,"summary_shown_at"?: string | null,"test_version"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_activities_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "mock_exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "learning_activities_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "actions": Json | null,"client_message_id": string | null,"content": string,"created_at": string,"id": string,"role": string,"session_id": string,"speaker": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actions"?: Json | null,"client_message_id"?: string | null,"content": string,"created_at"?: string,"id"?: string,"role": string,"session_id": string,"speaker"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "actions"?: Json | null,"client_message_id"?: string | null,"content"?: string,"created_at"?: string,"id"?: string,"role"?: string,"session_id"?: string,"speaker"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"mock_exam_answers": {
                  Row: {
                    "answer_client_message_ids": (string)[],"created_at": string,"exam_id": string,"id": string,"item_id": string,"updated_at": string,"user_id": string,"verdict": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_client_message_ids"?: (string)[],"created_at"?: string,"exam_id": string,"id"?: string,"item_id": string,"updated_at"?: string,"user_id": string,"verdict": string
                  }
                  Update: {
                    "answer_client_message_ids"?: (string)[],"created_at"?: string,"exam_id"?: string,"id"?: string,"item_id"?: string,"updated_at"?: string,"user_id"?: string,"verdict"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mock_exam_answers_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "mock_exams"
      referencedColumns: ["id"]
    }
                  ]
                },"mock_exam_english_answers": {
                  Row: {
                    "created_at": string,"exam_id": string,"feedback": string,"id": string,"prompt_id": string,"prompt_index": number,"request_id": string,"response_text": string,"section": string,"updated_at": string,"user_id": string,"verdict": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exam_id": string,"feedback": string,"id"?: string,"prompt_id": string,"prompt_index": number,"request_id": string,"response_text": string,"section": string,"updated_at"?: string,"user_id": string,"verdict": string
                  }
                  Update: {
                    "created_at"?: string,"exam_id"?: string,"feedback"?: string,"id"?: string,"prompt_id"?: string,"prompt_index"?: number,"request_id"?: string,"response_text"?: string,"section"?: string,"updated_at"?: string,"user_id"?: string,"verdict"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mock_exam_english_answers_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "mock_exams"
      referencedColumns: ["id"]
    }
                  ]
                },"mock_exams": {
                  Row: {
                    "completed_at": string | null,"correct_count": number,"created_at": string,"current_index": number,"duration_seconds": number | null,"english_stage": string,"id": string,"include_english_simulation": boolean,"incorrect_count": number,"interview_language": string,"question_ids": (string)[],"reading_outcome": string | null,"reading_passed": boolean | null,"reading_prompt_ids": (string)[],"report_markdown": string | null,"review_decision": string | null,"review_decision_at": string | null,"review_decision_note": string | null,"session_id": string | null,"status": string,"test_version": string,"updated_at": string,"user_id": string,"writing_outcome": string | null,"writing_passed": boolean | null,"writing_prompt_ids": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"correct_count"?: number,"created_at"?: string,"current_index"?: number,"duration_seconds"?: number | null,"english_stage"?: string,"id"?: string,"include_english_simulation"?: boolean,"incorrect_count"?: number,"interview_language"?: string,"question_ids"?: (string)[],"reading_outcome"?: string | null,"reading_passed"?: boolean | null,"reading_prompt_ids"?: (string)[],"report_markdown"?: string | null,"review_decision"?: string | null,"review_decision_at"?: string | null,"review_decision_note"?: string | null,"session_id"?: string | null,"status"?: string,"test_version": string,"updated_at"?: string,"user_id": string,"writing_outcome"?: string | null,"writing_passed"?: boolean | null,"writing_prompt_ids"?: (string)[]
                  }
                  Update: {
                    "completed_at"?: string | null,"correct_count"?: number,"created_at"?: string,"current_index"?: number,"duration_seconds"?: number | null,"english_stage"?: string,"id"?: string,"include_english_simulation"?: boolean,"incorrect_count"?: number,"interview_language"?: string,"question_ids"?: (string)[],"reading_outcome"?: string | null,"reading_passed"?: boolean | null,"reading_prompt_ids"?: (string)[],"report_markdown"?: string | null,"review_decision"?: string | null,"review_decision_at"?: string | null,"review_decision_note"?: string | null,"session_id"?: string | null,"status"?: string,"test_version"?: string,"updated_at"?: string,"user_id"?: string,"writing_outcome"?: string | null,"writing_passed"?: boolean | null,"writing_prompt_ids"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "mock_exams_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"id": string,"language": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"id": string,"language"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"id"?: string,"language"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recommendation_events": {
                  Row: {
                    "action_id": string,"action_type": string,"created_at": string,"event": string,"id": string,"snapshot_id": string | null,"surface": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_id": string,"action_type": string,"created_at"?: string,"event": string,"id"?: string,"snapshot_id"?: string | null,"surface": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "action_id"?: string,"action_type"?: string,"created_at"?: string,"event"?: string,"id"?: string,"snapshot_id"?: string | null,"surface"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recommendation_events_snapshot_id_fkey"
      columns: ["snapshot_id"]
isOneToOne: false
      referencedRelation: "learner_progress_snapshots"
      referencedColumns: ["id"]
    }
                  ]
                },"session_reports": {
                  Row: {
                    "analytics_data": Json | null,"created_at": string,"id": string,"session_id": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "analytics_data"?: Json | null,"created_at"?: string,"id"?: string,"session_id"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "analytics_data"?: Json | null,"created_at"?: string,"id"?: string,"session_id"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"sessions": {
                  Row: {
                    "current_goal": string | null,"current_item_attempts": number,"current_item_hint_used": boolean,"current_item_id": string | null,"current_mode": string,"ended_at": string | null,"id": string,"include_english_simulation": boolean,"local_date": string | null,"local_timezone": string | null,"mode_goal_pending": boolean,"mode_ready_pending": boolean,"started_at": string,"status": string,"test_version": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "current_goal"?: string | null,"current_item_attempts"?: number,"current_item_hint_used"?: boolean,"current_item_id"?: string | null,"current_mode"?: string,"ended_at"?: string | null,"id"?: string,"include_english_simulation"?: boolean,"local_date"?: string | null,"local_timezone"?: string | null,"mode_goal_pending"?: boolean,"mode_ready_pending"?: boolean,"started_at"?: string,"status"?: string,"test_version"?: string,"user_id": string
                  }
                  Update: {
                    "current_goal"?: string | null,"current_item_attempts"?: number,"current_item_hint_used"?: boolean,"current_item_id"?: string | null,"current_mode"?: string,"ended_at"?: string | null,"id"?: string,"include_english_simulation"?: boolean,"local_date"?: string | null,"local_timezone"?: string | null,"mode_goal_pending"?: boolean,"mode_ready_pending"?: boolean,"started_at"?: string,"status"?: string,"test_version"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_settings": {
                  Row: {
                    "account_timezone": string | null,"age_residency_exception": string | null,"ai_voice_id": string,"barge_in": string,"barge_in_sensitivity": number,"created_at": string,"font_size": string,"has_seen_welcome": boolean | null,"include_english_simulation": boolean | null,"input_device_id": string | null,"interview_timeframe": string | null,"language": string,"learning_goal": string | null,"learning_motivation": string | null,"learning_profile_updated_at": string | null,"learning_profile_version": number | null,"live_feedback_enabled": boolean,"location_state": string | null,"mic_consent_version": string | null,"mic_mode": string,"n400_filing_window": string | null,"notifications_enabled": boolean,"onboarding_completed_at": string | null,"onboarding_skipped_at": string | null,"onboarding_status": string,"output_device_id": string | null,"preferred_mode": string | null,"progress_report_frequency": string,"question_bank_test_version": string | null,"reminder_time": string,"self_rated_civics": string | null,"spoken_english_level": string | null,"theme": string,"updated_at": string,"user_id": string,"weekly_graded_answer_target": number | null,"workspace_layout": Json | null,"workspace_layout_rev": number
                  }
                  ComputedFields: never
                  Insert: {
                    "account_timezone"?: string | null,"age_residency_exception"?: string | null,"ai_voice_id"?: string,"barge_in"?: string,"barge_in_sensitivity"?: number,"created_at"?: string,"font_size"?: string,"has_seen_welcome"?: boolean | null,"include_english_simulation"?: boolean | null,"input_device_id"?: string | null,"interview_timeframe"?: string | null,"language"?: string,"learning_goal"?: string | null,"learning_motivation"?: string | null,"learning_profile_updated_at"?: string | null,"learning_profile_version"?: number | null,"live_feedback_enabled"?: boolean,"location_state"?: string | null,"mic_consent_version"?: string | null,"mic_mode"?: string,"n400_filing_window"?: string | null,"notifications_enabled"?: boolean,"onboarding_completed_at"?: string | null,"onboarding_skipped_at"?: string | null,"onboarding_status"?: string,"output_device_id"?: string | null,"preferred_mode"?: string | null,"progress_report_frequency"?: string,"question_bank_test_version"?: string | null,"reminder_time"?: string,"self_rated_civics"?: string | null,"spoken_english_level"?: string | null,"theme"?: string,"updated_at"?: string,"user_id": string,"weekly_graded_answer_target"?: number | null,"workspace_layout"?: Json | null,"workspace_layout_rev"?: number
                  }
                  Update: {
                    "account_timezone"?: string | null,"age_residency_exception"?: string | null,"ai_voice_id"?: string,"barge_in"?: string,"barge_in_sensitivity"?: number,"created_at"?: string,"font_size"?: string,"has_seen_welcome"?: boolean | null,"include_english_simulation"?: boolean | null,"input_device_id"?: string | null,"interview_timeframe"?: string | null,"language"?: string,"learning_goal"?: string | null,"learning_motivation"?: string | null,"learning_profile_updated_at"?: string | null,"learning_profile_version"?: number | null,"live_feedback_enabled"?: boolean,"location_state"?: string | null,"mic_consent_version"?: string | null,"mic_mode"?: string,"n400_filing_window"?: string | null,"notifications_enabled"?: boolean,"onboarding_completed_at"?: string | null,"onboarding_skipped_at"?: string | null,"onboarding_status"?: string,"output_device_id"?: string | null,"preferred_mode"?: string | null,"progress_report_frequency"?: string,"question_bank_test_version"?: string | null,"reminder_time"?: string,"self_rated_civics"?: string | null,"spoken_english_level"?: string | null,"theme"?: string,"updated_at"?: string,"user_id"?: string,"weekly_graded_answer_target"?: number | null,"workspace_layout"?: Json | null,"workspace_layout_rev"?: number
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "get_or_create_daily_learning_session":
{ Args: { "p_timezone": string,"p_user_id": string }; Returns: {
              "current_goal": string | null,
"current_item_attempts": number,
"current_item_hint_used": boolean,
"current_item_id": string | null,
"current_mode": string,
"ended_at": string | null,
"id": string,
"include_english_simulation": boolean,
"local_date": string | null,
"local_timezone": string | null,
"mode_goal_pending": boolean,
"mode_ready_pending": boolean,
"started_at": string,
"status": string,
"test_version": string,
"user_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "sessions"
        isOneToOne: false
        isSetofReturn: true
      } },
"match_progress_reports":
{ Args: { "match_count": number,"match_threshold": number,"p_user_id": string,"query_embedding": string }; Returns: {
              "date": string,"id": string,"report_markdown": string,"similarity": number
            }[]
                           },
"purge_old_messages":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"record_mock_exam_review_decision":
{ Args: { "p_decision": string,"p_exam_id": string,"p_note": string }; Returns: {
              "review_decision": string,"review_decision_at": string,"review_decision_note": string,"saved": boolean
            }[]
                           },
"start_mock_exam":
{ Args: { "p_exam_id": string,"p_first_question_id": string,"p_include_english_simulation": boolean,"p_reading_prompt_ids": (string)[],"p_session_id": string,"p_test_version": string,"p_writing_prompt_ids": (string)[] }; Returns: {
              "completed_at": string | null,
"correct_count": number,
"created_at": string,
"current_index": number,
"duration_seconds": number | null,
"english_stage": string,
"id": string,
"include_english_simulation": boolean,
"incorrect_count": number,
"interview_language": string,
"question_ids": (string)[],
"reading_outcome": string | null,
"reading_passed": boolean | null,
"reading_prompt_ids": (string)[],
"report_markdown": string | null,
"review_decision": string | null,
"review_decision_at": string | null,
"review_decision_note": string | null,
"session_id": string | null,
"status": string,
"test_version": string,
"updated_at": string,
"user_id": string,
"writing_outcome": string | null,
"writing_passed": boolean | null,
"writing_prompt_ids": (string)[]
            }
                          SetofOptions: {
        from: "*"
        to: "mock_exams"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
