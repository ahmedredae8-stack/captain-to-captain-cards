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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_access_requests: {
        Row: {
          agent_name: string
          created_at: string
          id: string
          purpose: string
          reviewed_at: string | null
          reviewed_by: string | null
          scope: string
          status: string
        }
        ComputedFields: never
        Insert: {
          agent_name: string
          created_at?: string
          id?: string
          purpose: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          scope?: string
          status?: string
        }
        Update: {
          agent_name?: string
          created_at?: string
          id?: string
          purpose?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          scope?: string
          status?: string
        }
        Relationships: []
      }
      artwork_poses: {
        Row: {
          category: string
          created_at: string
          created_by: string
          id: string
          image_path: string
          pose: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          created_by: string
          id?: string
          image_path: string
          pose: string
          subject: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string
          id?: string
          image_path?: string
          pose?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      catches: {
        Row: {
          created_at: string
          fish_id: string
          id: string
          qty: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fish_id: string
          id?: string
          qty?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          fish_id?: string
          id?: string
          qty?: number
          user_id?: string
        }
        Relationships: []
      }
      fleet_layout: {
        Row: {
          created_at: string
          id: string
          lanes: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          lanes?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          lanes?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "player_public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "player_public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          created_at: string
          id: string
          recipient_id: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          recipient_id?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          recipient_id?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "player_public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "player_public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          active_fleet: number[] | null
          avatar_index: number
          avatar_url: string | null
          created_at: string
          id: string
          last_seen: string
          name: string
          score: number
          sea_world: string | null
          theme_id: string
          user_id: string | null
          username_norm: string | null
        }
        ComputedFields: never
        Insert: {
          active_fleet?: number[] | null
          avatar_index?: number
          avatar_url?: string | null
          created_at?: string
          id?: string
          last_seen?: string
          name: string
          score?: number
          sea_world?: string | null
          theme_id?: string
          user_id?: string | null
          username_norm?: string | null
        }
        Update: {
          active_fleet?: number[] | null
          avatar_index?: number
          avatar_url?: string | null
          created_at?: string
          id?: string
          last_seen?: string
          name?: string
          score?: number
          sea_world?: string | null
          theme_id?: string
          user_id?: string | null
          username_norm?: string | null
        }
        Relationships: []
      }
      ship_overrides: {
        Row: {
          description: string | null
          hidden: boolean
          name: string | null
          price: number | null
          product_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          hidden?: boolean
          name?: string | null
          price?: number | null
          product_id: string
          updated_at?: string
        }
        Update: {
          description?: string | null
          hidden?: boolean
          name?: string | null
          price?: number | null
          product_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tribe_members: {
        Row: {
          contribution: number
          created_at: string
          id: string
          player_id: string
          rank: string
          tribe_id: string
        }
        ComputedFields: never
        Insert: {
          contribution?: number
          created_at?: string
          id?: string
          player_id: string
          rank?: string
          tribe_id: string
        }
        Update: {
          contribution?: number
          created_at?: string
          id?: string
          player_id?: string
          rank?: string
          tribe_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tribe_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "player_public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_members_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      tribe_quest_claims: {
        Row: {
          claimed_on: string
          player_id: string
          quest_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_on?: string
          player_id: string
          quest_id: string
        }
        Update: {
          claimed_on?: string
          player_id?: string
          quest_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tribe_quest_claims_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "player_public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_quest_claims_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      tribes: {
        Row: {
          created_at: string
          emblem: string
          id: string
          motto: string
          name: string
          owner_id: string
          score: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emblem?: string
          id?: string
          motto?: string
          name: string
          owner_id: string
          score?: number
        }
        Update: {
          created_at?: string
          emblem?: string
          id?: string
          motto?: string
          name?: string
          owner_id?: string
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "tribes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "player_public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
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
      player_public_profiles: {
        Row: {
          active_fleet: number[] | null
          avatar_index: number | null
          avatar_url: string | null
          created_at: string | null
          id: string | null
          last_seen: string | null
          name: string | null
          score: number | null
          sea_world: string | null
          theme_id: string | null
        }
        ComputedFields: never
        Insert: {
          active_fleet?: number[] | null
          avatar_index?: number | null
          avatar_url?: string | null
          created_at?: string | null
          id?: string | null
          last_seen?: string | null
          name?: string | null
          score?: number | null
          sea_world?: string | null
          theme_id?: string | null
        }
        Update: {
          active_fleet?: number[] | null
          avatar_index?: number | null
          avatar_url?: string | null
          created_at?: string | null
          id?: string | null
          last_seen?: string | null
          name?: string | null
          score?: number | null
          sea_world?: string | null
          theme_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      can_view_tribe_members: { Args: { _tribe_id: string }; Returns: boolean }
      claim_tribe_quest: {
        Args: { _player_id: string; _quest_id: string }
        Returns: number
      }
      owns_player: { Args: { _player_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
