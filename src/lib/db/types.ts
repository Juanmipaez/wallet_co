
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "account_rates": {
                  Row: {
                    "account_id": string,"created_at": string,"effective_from": string,"id": string,"rate_ea": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"created_at"?: string,"effective_from": string,"id"?: string,"rate_ea": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "account_id"?: string,"created_at"?: string,"effective_from"?: string,"id"?: string,"rate_ea"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_rates_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "account_rates_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"accounts": {
                  Row: {
                    "archived_at": string | null,"color": string | null,"created_at": string,"currency": string,"engine_settings": NonNullable<Json>,"gmf_exempt": boolean,"icon": string | null,"id": string,"institution": string | null,"last_reconciled_at": string | null,"name": string,"opening_balance_minor": number,"opening_date": string,"preset_code": string | null,"sort_order": number,"type": Database["public"]['Enums']["account_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"color"?: string | null,"created_at"?: string,"currency": string,"engine_settings"?: NonNullable<Json>,"gmf_exempt"?: boolean,"icon"?: string | null,"id"?: string,"institution"?: string | null,"last_reconciled_at"?: string | null,"name": string,"opening_balance_minor"?: number,"opening_date": string,"preset_code"?: string | null,"sort_order"?: number,"type": Database["public"]['Enums']["account_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"color"?: string | null,"created_at"?: string,"currency"?: string,"engine_settings"?: NonNullable<Json>,"gmf_exempt"?: boolean,"icon"?: string | null,"id"?: string,"institution"?: string | null,"last_reconciled_at"?: string | null,"name"?: string,"opening_balance_minor"?: number,"opening_date"?: string,"preset_code"?: string | null,"sort_order"?: number,"type"?: Database["public"]['Enums']["account_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounts_preset_code_fkey"
      columns: ["preset_code"]
isOneToOne: false
      referencedRelation: "institution_presets"
      referencedColumns: ["code"]
    }
                  ]
                },"budget_assignments": {
                  Row: {
                    "amount_minor": number,"budget_month_id": string,"category_id": string,"created_at": string,"id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"budget_month_id": string,"category_id": string,"created_at"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "amount_minor"?: number,"budget_month_id"?: string,"category_id"?: string,"created_at"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budget_assignments_budget_month_id_fkey"
      columns: ["budget_month_id"]
isOneToOne: false
      referencedRelation: "budget_months"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budget_assignments_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budget_assignments_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "category_usage"
      referencedColumns: ["category_id"]
    }
                  ]
                },"budget_months": {
                  Row: {
                    "created_at": string,"id": string,"month": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"month": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"month"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"card_purchases": {
                  Row: {
                    "created_at": string,"installments": number,"is_international": boolean,"leak_dismissed_at": string | null,"rate_ea_at_purchase": number | null,"transaction_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"installments": number,"is_international"?: boolean,"leak_dismissed_at"?: string | null,"rate_ea_at_purchase"?: number | null,"transaction_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"installments"?: number,"is_international"?: boolean,"leak_dismissed_at"?: string | null,"rate_ea_at_purchase"?: number | null,"transaction_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "card_purchases_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: true
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "archived_at": string | null,"color": string | null,"created_at": string,"icon": string | null,"id": string,"is_fixed": boolean,"is_system": boolean,"kind": Database["public"]['Enums']["category_kind"],"name": string,"parent_id": string | null,"system_key": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"color"?: string | null,"created_at"?: string,"icon"?: string | null,"id"?: string,"is_fixed"?: boolean,"is_system"?: boolean,"kind": Database["public"]['Enums']["category_kind"],"name": string,"parent_id"?: string | null,"system_key"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"color"?: string | null,"created_at"?: string,"icon"?: string | null,"id"?: string,"is_fixed"?: boolean,"is_system"?: boolean,"kind"?: Database["public"]['Enums']["category_kind"],"name"?: string,"parent_id"?: string | null,"system_key"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "category_usage"
      referencedColumns: ["category_id"]
    }
                  ]
                },"expected_income": {
                  Row: {
                    "account_id": string | null,"amount_minor": number,"category_id": string | null,"created_at": string,"currency": string,"date": string,"id": string,"note": string | null,"received_tx_id": string | null,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"amount_minor": number,"category_id"?: string | null,"created_at"?: string,"currency": string,"date": string,"id"?: string,"note"?: string | null,"received_tx_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "account_id"?: string | null,"amount_minor"?: number,"category_id"?: string | null,"created_at"?: string,"currency"?: string,"date"?: string,"id"?: string,"note"?: string | null,"received_tx_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expected_income_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "expected_income_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expected_income_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expected_income_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "category_usage"
      referencedColumns: ["category_id"]
    },{
      foreignKeyName: "expected_income_received_tx_id_fkey"
      columns: ["received_tx_id"]
isOneToOne: true
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"fx_rates": {
                  Row: {
                    "created_at": string,"date": string,"quote": string,"rate_per_usd": number,"source": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"quote": string,"rate_per_usd": number,"source": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"quote"?: string,"rate_per_usd"?: number,"source"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"institution_presets": {
                  Row: {
                    "code": string,"color": string,"country": string,"created_at": string,"defaults": NonNullable<Json>,"logo_url": string | null,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"color": string,"country": string,"created_at"?: string,"defaults"?: NonNullable<Json>,"logo_url"?: string | null,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"color"?: string,"country"?: string,"created_at"?: string,"defaults"?: NonNullable<Json>,"logo_url"?: string | null,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"invite_codes": {
                  Row: {
                    "code": string,"created_at": string,"expires_at": string | null,"max_uses": number,"uses": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"expires_at"?: string | null,"max_uses"?: number,"uses"?: number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"expires_at"?: string | null,"max_uses"?: number,"uses"?: number
                  }
                  Relationships: [
                    
                  ]
                },"labels": {
                  Row: {
                    "color": string | null,"created_at": string,"id": string,"name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"name": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "base_currency": string,"created_at": string,"display_name": string | null,"invite_code_used": string | null,"locale": string,"timezone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_currency"?: string,"created_at"?: string,"display_name"?: string | null,"invite_code_used"?: string | null,"locale"?: string,"timezone"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "base_currency"?: string,"created_at"?: string,"display_name"?: string | null,"invite_code_used"?: string | null,"locale"?: string,"timezone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"transaction_labels": {
                  Row: {
                    "created_at": string,"label_id": string,"transaction_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"label_id": string,"transaction_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"label_id"?: string,"transaction_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transaction_labels_label_id_fkey"
      columns: ["label_id"]
isOneToOne: false
      referencedRelation: "labels"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transaction_labels_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "account_id": string,"amount_minor": number,"category_id": string | null,"created_at": string,"date": string,"engine_key": string | null,"fx_rate": number | null,"id": string,"kind": Database["public"]['Enums']["tx_kind"],"merchant": string | null,"note": string | null,"parent_tx_id": string | null,"source": string,"transfer_group_id": string | null,"updated_at": string,"user_id": string,"gmf_fee": {
              "account_id": string,
"amount_minor": number,
"category_id": string | null,
"created_at": string,
"date": string,
"engine_key": string | null,
"fx_rate": number | null,
"id": string,
"kind": Database["public"]['Enums']["tx_kind"],
"merchant": string | null,
"note": string | null,
"parent_tx_id": string | null,
"source": string,
"transfer_group_id": string | null,
"updated_at": string,
"user_id": string
            } | null,"transfer_counterpart": {
              "account_id": string,
"amount_minor": number,
"category_id": string | null,
"created_at": string,
"date": string,
"engine_key": string | null,
"fx_rate": number | null,
"id": string,
"kind": Database["public"]['Enums']["tx_kind"],
"merchant": string | null,
"note": string | null,
"parent_tx_id": string | null,
"source": string,
"transfer_group_id": string | null,
"updated_at": string,
"user_id": string
            } | null
                  }
                  ComputedFields: "gmf_fee" | "transfer_counterpart"
                  Insert: {
                    "account_id": string,"amount_minor": number,"category_id"?: string | null,"created_at"?: string,"date": string,"engine_key"?: string | null,"fx_rate"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["tx_kind"],"merchant"?: string | null,"note"?: string | null,"parent_tx_id"?: string | null,"source"?: string,"transfer_group_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "account_id"?: string,"amount_minor"?: number,"category_id"?: string | null,"created_at"?: string,"date"?: string,"engine_key"?: string | null,"fx_rate"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["tx_kind"],"merchant"?: string | null,"note"?: string | null,"parent_tx_id"?: string | null,"source"?: string,"transfer_group_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "account_balances"
      referencedColumns: ["account_id"]
    },{
      foreignKeyName: "transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "category_usage"
      referencedColumns: ["category_id"]
    },{
      foreignKeyName: "transactions_parent_tx_id_fkey"
      columns: ["parent_tx_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "account_balances": {
                  Row: {
                    "account_id": string,"balance_minor": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"category_usage": {
                  Row: {
                    "category_id": string,"last_account_id": string | null,"use_count": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "account_balances_on":
{ Args: { "p_date": string }; Returns: {
              "account_id": string,"balance_minor": string,"currency": string,"type": Database["public"]['Enums']["account_type"]
            }[]
                           },
"account_daily_flows":
{ Args: { "p_account_id": string }; Returns: {
              "date": string,"flow_minor": string,"interest_minor": string
            }[]
                           },
"create_card_purchase":
{ Args: { "account_id": string,"amount_minor": number,"category_id": string,"date": string,"installments": number,"is_international"?: boolean,"note"?: string }; Returns: string
                           },
"create_transfer":
{ Args: { "amount_in_minor": number,"amount_out_minor": number,"date": string,"from_account_id": string,"fx_rate": number,"note"?: string,"to_account_id": string }; Returns: string
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"fx_rates_on":
{ Args: { "p_date": string }; Returns: {
              "date": string,"quote": string,"rate_per_usd": string
            }[]
                           },
"gmf_fee":
{ Args: { "": Database["public"]['Tables']["transactions"]['Row'] }; Returns: { error: true } & "the function public.gmf_fee with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
                          SetofOptions: {
        from: "transactions"
        to: "transactions"
        isOneToOne: true
        isSetofReturn: true
      } },
"rate_ea_on":
{ Args: { "account_id": string,"on_date": string }; Returns: number
                           },
"receive_expected_income":
{ Args: { "account_id": string,"amount_minor": number,"category_id"?: string,"date": string,"expected_income_id": string,"note"?: string }; Returns: string
                           },
"reconcile_account":
{ Args: { "account_id": string,"balance_minor": number }; Returns: number
                           },
"redeem_invite_code":
{ Args: { "code": string }; Returns: string
                           },
"seed_default_categories":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"set_budget_assignment":
{ Args: { "amount_minor": number,"category_id": string,"month": string }; Returns: undefined
                           },
"set_transaction_labels":
{ Args: { "names": (string)[],"transaction_id": string }; Returns: boolean
                           },
"transfer_counterpart":
{ Args: { "": Database["public"]['Tables']["transactions"]['Row'] }; Returns: { error: true } & "the function public.transfer_counterpart with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
                          SetofOptions: {
        from: "transactions"
        to: "transactions"
        isOneToOne: true
        isSetofReturn: true
      } },
"update_card_purchase":
{ Args: { "account_id": string,"amount_minor": number,"category_id": string,"date": string,"installments": number,"is_international"?: boolean,"note"?: string,"transaction_id": string }; Returns: boolean
                           },
"update_transfer":
{ Args: { "amount_in_minor": number,"amount_out_minor": number,"date": string,"from_account_id": string,"fx_rate": number,"note"?: string,"to_account_id": string,"transfer_group_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "account_type": "cash"|"savings"|"checking"|"wallet"|"credit_card"|"loan"|"cdt"|"investment"|"other","category_kind": "income"|"expense","tx_kind": "expense"|"income"|"transfer"|"adjustment"|"interest"|"fee"|"installment_interest"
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
  "public": {
          Enums: {
            "account_type": ["cash", "savings", "checking", "wallet", "credit_card", "loan", "cdt", "investment", "other"],"category_kind": ["income", "expense"],"tx_kind": ["expense", "income", "transfer", "adjustment", "interest", "fee", "installment_interest"]
          }
        }
} as const
