export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      admin_actions: {
        Row: {
          action: string
          actor_id: string | null
          country_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          country_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          country_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_actions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_actions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "admin_actions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "admin_actions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      app_maintenance_mode: {
        Row: {
          enabled: boolean
          hidden_apps: string[]
          hide_site: boolean
          id: number
          message_body: string
          message_title: string
          pages: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          hidden_apps?: string[]
          hide_site?: boolean
          id: number
          message_body?: string
          message_title?: string
          pages?: string[]
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          hidden_apps?: string[]
          hide_site?: boolean
          id?: number
          message_body?: string
          message_title?: string
          pages?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      app_update_log: {
        Row: {
          actor_id: string | null
          actor_label: string
          created_at: string
          details: NonNullable<Json>
          id: string
          source: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_label?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          source?: string
          summary: string
        }
        Update: {
          actor_id?: string | null
          actor_label?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          source?: string
          summary?: string
        }
        Relationships: []
      }
      bilateral_agreement_runs: {
        Row: {
          agreement_id: string
          created_at: string
          id: string
          run_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          agreement_id: string
          created_at?: string
          id?: string
          run_date: string
          status: string
        }
        Update: {
          agreement_id?: string
          created_at?: string
          id?: string
          run_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilateral_agreement_runs_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "bilateral_agreements"
            referencedColumns: ["id"]
          },
        ]
      }
      bilateral_agreements: {
        Row: {
          a_amount: number | null
          a_balance: number
          a_coal: number
          a_copper: number
          a_iron: number
          a_oil: number
          a_resource: string | null
          a_uranium: number
          b_amount: number | null
          b_balance: number
          b_coal: number
          b_copper: number
          b_iron: number
          b_oil: number
          b_resource: string | null
          b_uranium: number
          cancelled_at: string | null
          cancelled_by: string | null
          country_a_id: string
          country_b_id: string
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          interval_days: number
          next_run_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          a_amount?: number | null
          a_balance?: number
          a_coal?: number
          a_copper?: number
          a_iron?: number
          a_oil?: number
          a_resource?: string | null
          a_uranium?: number
          b_amount?: number | null
          b_balance?: number
          b_coal?: number
          b_copper?: number
          b_iron?: number
          b_oil?: number
          b_resource?: string | null
          b_uranium?: number
          cancelled_at?: string | null
          cancelled_by?: string | null
          country_a_id: string
          country_b_id: string
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          interval_days: number
          next_run_date: string
          status?: string
        }
        Update: {
          a_amount?: number | null
          a_balance?: number
          a_coal?: number
          a_copper?: number
          a_iron?: number
          a_oil?: number
          a_resource?: string | null
          a_uranium?: number
          b_amount?: number | null
          b_balance?: number
          b_coal?: number
          b_copper?: number
          b_iron?: number
          b_oil?: number
          b_resource?: string | null
          b_uranium?: number
          cancelled_at?: string | null
          cancelled_by?: string | null
          country_a_id?: string
          country_b_id?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          interval_days?: number
          next_run_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilateral_agreements_country_a_id_fkey"
            columns: ["country_a_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bilateral_agreements_country_a_id_fkey"
            columns: ["country_a_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "bilateral_agreements_country_a_id_fkey"
            columns: ["country_a_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "bilateral_agreements_country_a_id_fkey"
            columns: ["country_a_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "bilateral_agreements_country_b_id_fkey"
            columns: ["country_b_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bilateral_agreements_country_b_id_fkey"
            columns: ["country_b_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "bilateral_agreements_country_b_id_fkey"
            columns: ["country_b_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "bilateral_agreements_country_b_id_fkey"
            columns: ["country_b_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      countries: {
        Row: {
          aa_defense: number
          balance: number
          coal: number
          copper: number
          created_at: string
          flag: string
          id: string
          indestructible_buildings: boolean
          iron: number
          missile_1: number
          missile_2: number
          missile_3: number
          name: string
          oil: number
          soldier_packs: number
          tank_packs: number
          uranium: number
        }
        ComputedFields: never
        Insert: {
          aa_defense?: number
          balance?: number
          coal?: number
          copper?: number
          created_at?: string
          flag?: string
          id?: string
          indestructible_buildings?: boolean
          iron?: number
          missile_1?: number
          missile_2?: number
          missile_3?: number
          name: string
          oil?: number
          soldier_packs?: number
          tank_packs?: number
          uranium?: number
        }
        Update: {
          aa_defense?: number
          balance?: number
          coal?: number
          copper?: number
          created_at?: string
          flag?: string
          id?: string
          indestructible_buildings?: boolean
          iron?: number
          missile_1?: number
          missile_2?: number
          missile_3?: number
          name?: string
          oil?: number
          soldier_packs?: number
          tank_packs?: number
          uranium?: number
        }
        Relationships: []
      }
      country_suggestions: {
        Row: {
          country_id: string | null
          created_at: string
          id: string
          name: string
          note: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          id?: string
          name: string
          note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          id?: string
          name?: string
          note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "country_suggestions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "country_suggestions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "country_suggestions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "country_suggestions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "country_suggestions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      economy_bonuses: {
        Row: {
          country_id: string | null
          created_at: string
          created_by: string
          ends_at: string
          id: string
          percent: number
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          created_by: string
          ends_at: string
          id?: string
          percent: number
          starts_at?: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          percent?: number
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "economy_bonuses_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "economy_bonuses_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "economy_bonuses_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "economy_bonuses_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      economy_runs: {
        Row: {
          id: string
          ran_at: string
          run_date: string
          run_number: number
          summary: NonNullable<Json>
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          ran_at?: string
          run_date: string
          run_number?: number
          summary?: NonNullable<Json>
          triggered_by?: string | null
        }
        Update: {
          id?: string
          ran_at?: string
          run_date?: string
          run_number?: number
          summary?: NonNullable<Json>
          triggered_by?: string | null
        }
        Relationships: []
      }
      main_admin_test_sessions: {
        Row: {
          active_test_country_id: string
          original_country_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_test_country_id: string
          original_country_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active_test_country_id?: string
          original_country_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "main_admin_test_sessions_active_test_country_id_fkey"
            columns: ["active_test_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "main_admin_test_sessions_active_test_country_id_fkey"
            columns: ["active_test_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "main_admin_test_sessions_active_test_country_id_fkey"
            columns: ["active_test_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "main_admin_test_sessions_active_test_country_id_fkey"
            columns: ["active_test_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "main_admin_test_sessions_original_country_id_fkey"
            columns: ["original_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "main_admin_test_sessions_original_country_id_fkey"
            columns: ["original_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "main_admin_test_sessions_original_country_id_fkey"
            columns: ["original_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "main_admin_test_sessions_original_country_id_fkey"
            columns: ["original_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      market_audit_events: {
        Row: {
          actor_country_id: string | null
          counterparty_country_id: string | null
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: number
          negotiation_id: string | null
          offer_id: string | null
          quantity: number | null
          resource: string | null
          total_price: number | null
        }
        ComputedFields: never
        Insert: {
          actor_country_id?: string | null
          counterparty_country_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: never
          negotiation_id?: string | null
          offer_id?: string | null
          quantity?: number | null
          resource?: string | null
          total_price?: number | null
        }
        Update: {
          actor_country_id?: string | null
          counterparty_country_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: never
          negotiation_id?: string | null
          offer_id?: string | null
          quantity?: number | null
          resource?: string | null
          total_price?: number | null
        }
        Relationships: []
      }
      market_negotiations: {
        Row: {
          buyer_country_id: string
          created_at: string
          expires_at: string
          id: string
          last_offer_by: string
          offer_id: string
          quantity: number
          status: string
          total_price: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_country_id: string
          created_at?: string
          expires_at?: string
          id?: string
          last_offer_by: string
          offer_id: string
          quantity: number
          status?: string
          total_price: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          buyer_country_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          last_offer_by?: string
          offer_id?: string
          quantity?: number
          status?: string
          total_price?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_negotiations_buyer_country_id_fkey"
            columns: ["buyer_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_negotiations_buyer_country_id_fkey"
            columns: ["buyer_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_negotiations_buyer_country_id_fkey"
            columns: ["buyer_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_negotiations_buyer_country_id_fkey"
            columns: ["buyer_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_negotiations_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "market_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      market_offers: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          quantity_remaining: number
          quantity_total: number
          resource: string
          seller_country_id: string
          status: string
          total_price_remaining: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          quantity_remaining: number
          quantity_total: number
          resource: string
          seller_country_id: string
          status?: string
          total_price_remaining: number
          unit_price: number
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          quantity_remaining?: number
          quantity_total?: number
          resource?: string
          seller_country_id?: string
          status?: string
          total_price_remaining?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "market_offers_seller_country_id_fkey"
            columns: ["seller_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_offers_seller_country_id_fkey"
            columns: ["seller_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_offers_seller_country_id_fkey"
            columns: ["seller_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_offers_seller_country_id_fkey"
            columns: ["seller_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      market_sales: {
        Row: {
          buyer_country_id: string
          created_at: string
          id: string
          offer_id: string
          quantity: number
          resource: string
          seller_country_id: string
          total_price: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          buyer_country_id: string
          created_at?: string
          id?: string
          offer_id: string
          quantity: number
          resource: string
          seller_country_id: string
          total_price: number
          unit_price: number
        }
        Update: {
          buyer_country_id?: string
          created_at?: string
          id?: string
          offer_id?: string
          quantity?: number
          resource?: string
          seller_country_id?: string
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "market_sales_buyer_country_id_fkey"
            columns: ["buyer_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_sales_buyer_country_id_fkey"
            columns: ["buyer_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_sales_buyer_country_id_fkey"
            columns: ["buyer_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_sales_buyer_country_id_fkey"
            columns: ["buyer_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_sales_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "market_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_sales_seller_country_id_fkey"
            columns: ["seller_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_sales_seller_country_id_fkey"
            columns: ["seller_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_sales_seller_country_id_fkey"
            columns: ["seller_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "market_sales_seller_country_id_fkey"
            columns: ["seller_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      missile_strikes: {
        Row: {
          aa_defense: number
          actor_id: string | null
          attacker_country_id: string | null
          created_at: string
          defender_country_id: string | null
          destroyed: NonNullable<Json>
          id: string
          missile_code: string
          region_aa: number | null
          region_id: string | null
          region_name: string
          required_aa: number | null
          result: string
          salvo_index: number | null
        }
        ComputedFields: never
        Insert: {
          aa_defense?: number
          actor_id?: string | null
          attacker_country_id?: string | null
          created_at?: string
          defender_country_id?: string | null
          destroyed?: NonNullable<Json>
          id?: string
          missile_code: string
          region_aa?: number | null
          region_id?: string | null
          region_name?: string
          required_aa?: number | null
          result: string
          salvo_index?: number | null
        }
        Update: {
          aa_defense?: number
          actor_id?: string | null
          attacker_country_id?: string | null
          created_at?: string
          defender_country_id?: string | null
          destroyed?: NonNullable<Json>
          id?: string
          missile_code?: string
          region_aa?: number | null
          region_id?: string | null
          region_name?: string
          required_aa?: number | null
          result?: string
          salvo_index?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "missile_strikes_attacker_country_id_fkey"
            columns: ["attacker_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "missile_strikes_attacker_country_id_fkey"
            columns: ["attacker_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "missile_strikes_attacker_country_id_fkey"
            columns: ["attacker_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "missile_strikes_attacker_country_id_fkey"
            columns: ["attacker_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "missile_strikes_defender_country_id_fkey"
            columns: ["defender_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "missile_strikes_defender_country_id_fkey"
            columns: ["defender_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "missile_strikes_defender_country_id_fkey"
            columns: ["defender_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "missile_strikes_defender_country_id_fkey"
            columns: ["defender_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      player_activity: {
        Row: {
          last_seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen_at?: string
          user_id: string
        }
        Update: {
          last_seen_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          country_id: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          username?: string | null
        }
        Update: {
          country_id?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "profiles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "profiles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      region_occupations: {
        Row: {
          current_country_id: string
          id: string
          occupied_at: string
          previous_country_id: string
          region_id: string
        }
        ComputedFields: never
        Insert: {
          current_country_id: string
          id?: string
          occupied_at?: string
          previous_country_id: string
          region_id: string
        }
        Update: {
          current_country_id?: string
          id?: string
          occupied_at?: string
          previous_country_id?: string
          region_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "region_occupations_current_country_id_fkey"
            columns: ["current_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "region_occupations_current_country_id_fkey"
            columns: ["current_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "region_occupations_current_country_id_fkey"
            columns: ["current_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "region_occupations_current_country_id_fkey"
            columns: ["current_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "region_occupations_previous_country_id_fkey"
            columns: ["previous_country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "region_occupations_previous_country_id_fkey"
            columns: ["previous_country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "region_occupations_previous_country_id_fkey"
            columns: ["previous_country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "region_occupations_previous_country_id_fkey"
            columns: ["previous_country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "region_occupations_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "regions"
            referencedColumns: ["id"]
          },
        ]
      }
      region_slots: {
        Row: {
          building: Database["public"]["Enums"]["building_type"]
          built_at: string | null
          built_by: string | null
          created_at: string
          id: string
          region_id: string
          slot_index: number
        }
        ComputedFields: never
        Insert: {
          building: Database["public"]["Enums"]["building_type"]
          built_at?: string | null
          built_by?: string | null
          created_at?: string
          id?: string
          region_id: string
          slot_index: number
        }
        Update: {
          building?: Database["public"]["Enums"]["building_type"]
          built_at?: string | null
          built_by?: string | null
          created_at?: string
          id?: string
          region_id?: string
          slot_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "region_slots_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "regions"
            referencedColumns: ["id"]
          },
        ]
      }
      regions: {
        Row: {
          aa_defense: number
          country_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          aa_defense?: number
          country_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          aa_defense?: number
          country_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "regions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "regions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "regions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      shop_items: {
        Row: {
          active: boolean
          building: Database["public"]["Enums"]["building_type"] | null
          category: string
          code: string
          cost_coal: number
          cost_copper: number
          cost_iron: number
          cost_kr: number
          cost_oil: number
          cost_uranium: number
          description: string
          income_kr: number
          name: string
          produces: string | null
          produces_amount: number
          sort_order: number
          upkeep_coal: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          building?: Database["public"]["Enums"]["building_type"] | null
          category: string
          code: string
          cost_coal?: number
          cost_copper?: number
          cost_iron?: number
          cost_kr?: number
          cost_oil?: number
          cost_uranium?: number
          description?: string
          income_kr?: number
          name: string
          produces?: string | null
          produces_amount?: number
          sort_order?: number
          upkeep_coal?: number
        }
        Update: {
          active?: boolean
          building?: Database["public"]["Enums"]["building_type"] | null
          category?: string
          code?: string
          cost_coal?: number
          cost_copper?: number
          cost_iron?: number
          cost_kr?: number
          cost_oil?: number
          cost_uranium?: number
          description?: string
          income_kr?: number
          name?: string
          produces?: string | null
          produces_amount?: number
          sort_order?: number
          upkeep_coal?: number
        }
        Relationships: []
      }
      transactions: {
        Row: {
          actor_id: string | null
          amount_kr: number
          country_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          kind: string
          label: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount_kr?: number
          country_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind: string
          label: string
        }
        Update: {
          actor_id?: string | null
          amount_kr?: number
          country_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind?: string
          label?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "country_stats"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "transactions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "public_ranking"
            referencedColumns: ["country_id"]
          },
          {
            foreignKeyName: "transactions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "world_country_stats"
            referencedColumns: ["country_id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      country_stats: {
        Row: {
          aa_defense: number | null
          balance: number | null
          coal: number | null
          coal_prod: number | null
          coal_upkeep: number | null
          copper: number | null
          copper_prod: number | null
          country_id: string | null
          flag: string | null
          fort_votes: number | null
          forts: number | null
          gross_income: number | null
          iron: number | null
          iron_prod: number | null
          military_value: number | null
          missile_1: number | null
          missile_2: number | null
          missile_3: number | null
          name: string | null
          oil: number | null
          oil_prod: number | null
          region_aa_total: number | null
          regions_count: number | null
          soldier_packs: number | null
          tank_packs: number | null
          total_votes: number | null
          uranium: number | null
          uranium_prod: number | null
          vote_potential: number | null
          war_votes: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      market_price_history: {
        Row: {
          created_at: string | null
          quantity: number | null
          resource: string | null
          total_price: number | null
          unit_price: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          quantity?: number | null
          resource?: string | null
          total_price?: number | null
          unit_price?: number | null
        }
        Update: {
          created_at?: string | null
          quantity?: number | null
          resource?: string | null
          total_price?: number | null
          unit_price?: number | null
        }
        Relationships: []
      }
      public_ranking: {
        Row: {
          country_id: string | null
          flag: string | null
          gross_income: number | null
          military_value: number | null
          name: string | null
          regions_count: number | null
          war_votes: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      world_country_stats: {
        Row: {
          aa_defense: number | null
          balance: number | null
          coal: number | null
          coal_prod: number | null
          coal_upkeep: number | null
          copper: number | null
          copper_prod: number | null
          country_id: string | null
          flag: string | null
          fort_votes: number | null
          forts: number | null
          gross_income: number | null
          iron: number | null
          iron_prod: number | null
          military_value: number | null
          missile_1: number | null
          missile_2: number | null
          missile_3: number | null
          name: string | null
          oil: number | null
          oil_prod: number | null
          region_aa_total: number | null
          regions_count: number | null
          soldier_packs: number | null
          tank_packs: number | null
          total_votes: number | null
          uranium: number | null
          uranium_prod: number | null
          vote_potential: number | null
          war_votes: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      admin_adjust_country: {
        Args: { p_country_id: string; p_note?: string; p_patch: Json }
        Returns: Json
      }
      admin_assign_country: {
        Args: { p_country_id: string; p_user_id: string }
        Returns: Json
      }
      admin_cancel_bilateral_agreement: {
        Args: { p_agreement_id: string }
        Returns: Json
      }
      admin_create_bilateral_agreement: {
        Args: {
          p_a_amount: number
          p_a_resource: string
          p_b_amount: number
          p_b_resource: string
          p_country_a_id: string
          p_country_b_id: string
          p_ends_at: string
          p_interval_days: number
        }
        Returns: string
      }
      admin_create_bilateral_agreement_v2: {
        Args: {
          p_a_balance: number
          p_a_coal: number
          p_a_copper: number
          p_a_iron: number
          p_a_oil: number
          p_a_uranium: number
          p_b_balance: number
          p_b_coal: number
          p_b_copper: number
          p_b_iron: number
          p_b_oil: number
          p_b_uranium: number
          p_country_a_id: string
          p_country_b_id: string
          p_ends_at: string
          p_interval_days: number
        }
        Returns: string
      }
      admin_create_country: {
        Args: { p_flag?: string; p_name: string }
        Returns: string
      }
      admin_create_country_for_user: {
        Args: { p_flag?: string; p_name: string; p_user_id: string }
        Returns: string
      }
      admin_create_region: {
        Args: { p_country_id: string; p_name: string }
        Returns: string
      }
      admin_delete_country: { Args: { p_country_id: string }; Returns: Json }
      admin_delete_region: { Args: { p_region_id: string }; Returns: Json }
      admin_grant_building: {
        Args: {
          p_building: string
          p_country_id: string
          p_quantity?: number
          p_region_id: string
          p_slot_index: number
        }
        Returns: Json
      }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          country_id: string
          country_name: string
          display_name: string
          email: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      admin_occupy_region: {
        Args: { p_new_country_id: string; p_region_id: string }
        Returns: Json
      }
      admin_purge_player: { Args: { p_user_id: string }; Returns: Json }
      admin_remove_income_bonus: { Args: { p_bonus_id: string }; Returns: Json }
      admin_reset_update_log: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_revert_region_occupation: {
        Args: { p_region_id: string }
        Returns: Json
      }
      admin_review_country_suggestion: {
        Args: { p_accept: boolean; p_id: string }
        Returns: Json
      }
      admin_set_country_flag: {
        Args: { p_country_id: string; p_flag: string }
        Returns: undefined
      }
      admin_set_region_aa: {
        Args: { p_region_id: string; p_value: number }
        Returns: Json
      }
      admin_start_income_bonus:
        | { Args: { p_hours: number; p_percent: number }; Returns: Json }
        | {
            Args: { p_country_id?: string; p_hours: number; p_percent: number }
            Returns: Json
          }
      admin_toggle_shop_item: {
        Args: { p_active: boolean; p_code: string }
        Returns: Json
      }
      admin_upsert_shop_item: { Args: { p_item: Json }; Returns: string }
      assert_can_manage: { Args: { p_country_id: string }; Returns: undefined }
      build_factories_batch: {
        Args: { p_item_code: string; p_targets: Json }
        Returns: Json
      }
      build_in_slot: {
        Args: { p_item_code: string; p_region_id: string; p_slot_index: number }
        Returns: Json
      }
      build_mines_batch: {
        Args: { p_item_code: string; p_targets: Json }
        Returns: Json
      }
      cancel_country_suggestion: { Args: { p_id: string }; Returns: undefined }
      charge_country: {
        Args: {
          p_country_id: string
          p_item: Omit<
            Database["public"]["Tables"]["shop_items"]["Row"],
            Database["public"]["Tables"]["shop_items"]["ComputedFields"]
          >
          p_qty: number
        }
        Returns: undefined
      }
      claim_main_admin: { Args: Record<PropertyKey, never>; Returns: Json }
      demolish_slot: { Args: { p_slot_id: string }; Returns: Json }
      grant_starter_factories: {
        Args: { p_country_id: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      launch_missile: {
        Args: {
          p_country_id: string
          p_missile_code: string
          p_mode?: string
          p_region_id: string
          p_slot_ids?: string[]
        }
        Returns: Json
      }
      launch_salvo: {
        Args: {
          p_count?: number
          p_country_id: string
          p_missile_code: string
          p_mode?: string
          p_region_id: string
          p_slot_ids?: string[]
        }
        Returns: Json
      }
      main_admin_exists: { Args: Record<PropertyKey, never>; Returns: boolean }
      main_admin_switch_test_country: {
        Args: { p_target: string }
        Returns: Json
      }
      market_buy: {
        Args: { p_offer_id: string; p_quantity: number }
        Returns: Json
      }
      market_buy_total: {
        Args: { p_offer_id: string; p_quantity: number }
        Returns: Json
      }
      market_cancel_offer: { Args: { p_offer_id: string }; Returns: undefined }
      market_create_offer: {
        Args: { p_quantity: number; p_resource: string; p_unit_price: number }
        Returns: string
      }
      market_create_offer_total: {
        Args: { p_quantity: number; p_resource: string; p_total_price: number }
        Returns: string
      }
      market_expire_offers: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      market_is_offer_seller: { Args: { p_offer_id: string }; Returns: boolean }
      market_propose: {
        Args: { p_offer_id: string; p_quantity: number; p_unit_price: number }
        Returns: string
      }
      market_propose_total: {
        Args: { p_offer_id: string; p_quantity: number; p_total_price: number }
        Returns: string
      }
      market_respond_negotiation: {
        Args: {
          p_action: string
          p_negotiation_id: string
          p_quantity?: number
          p_unit_price?: number
        }
        Returns: Json
      }
      market_respond_negotiation_total: {
        Args: {
          p_action: string
          p_negotiation_id: string
          p_quantity?: number
          p_total_price?: number
        }
        Returns: Json
      }
      market_update_offer_price: {
        Args: { p_offer_id: string; p_unit_price: number }
        Returns: undefined
      }
      market_update_offer_total: {
        Args: { p_offer_id: string; p_total_price: number }
        Returns: undefined
      }
      my_country_id: { Args: Record<PropertyKey, never>; Returns: string }
      purchase_aa: {
        Args: { p_country_id: string; p_qty?: number; p_region_id: string }
        Returns: Json
      }
      purchase_unit: {
        Args: { p_country_id: string; p_item_code: string; p_qty?: number }
        Returns: Json
      }
      record_player_activity: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      rename_region: {
        Args: { p_name: string; p_region_id: string }
        Returns: Json
      }
      reverse_last_daily_economy: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      run_bilateral_agreements: { Args: { p_run_date?: string }; Returns: Json }
      run_daily_economy: { Args: { p_run_date?: string }; Returns: Json }
      set_user_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: Json
      }
      suggest_country: {
        Args: { p_name: string; p_note?: string }
        Returns: string
      }
      sync_country_aa: { Args: { p_country_id: string }; Returns: undefined }
      transfer_resource: {
        Args: {
          p_amount: number
          p_from_country_id: string
          p_resource: string
          p_to_country_id: string
        }
        Returns: Json
      }
      upgrade_building_in_slot: {
        Args: { p_item_code: string; p_region_id: string; p_slot_index: number }
        Returns: Json
      }
      username_taken: { Args: { p_username: string }; Returns: boolean }
    }
    Enums: {
      app_role: "PLAYER" | "ADMIN" | "MAIN_ADMIN"
      building_type:
        | "factory_1"
        | "factory_2"
        | "factory_3"
        | "factory_4"
        | "factory_5"
        | "mine_coal"
        | "mine_oil"
        | "mine_copper"
        | "mine_iron"
        | "mine_uranium"
        | "fort_1"
        | "fort_2"
        | "fort_3"
        | "factory_6"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["PLAYER", "ADMIN", "MAIN_ADMIN"],
      building_type: [
        "factory_1",
        "factory_2",
        "factory_3",
        "factory_4",
        "factory_5",
        "mine_coal",
        "mine_oil",
        "mine_copper",
        "mine_iron",
        "mine_uranium",
        "fort_1",
        "fort_2",
        "fort_3",
        "factory_6",
      ],
    },
  },
} as const
