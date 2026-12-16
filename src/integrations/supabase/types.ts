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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      autoevaluaciones: {
        Row: {
          calificacion: Database["public"]["Enums"]["skill_rating"]
          created_at: string
          evidencia: string
          fecha_envio: string | null
          persona_id: string
          skill: Database["public"]["Enums"]["skill_key"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calificacion: Database["public"]["Enums"]["skill_rating"]
          created_at?: string
          evidencia?: string
          fecha_envio?: string | null
          persona_id: string
          skill: Database["public"]["Enums"]["skill_key"]
          updated_at?: string
        }
        Update: {
          calificacion?: Database["public"]["Enums"]["skill_rating"]
          created_at?: string
          evidencia?: string
          fecha_envio?: string | null
          persona_id?: string
          skill?: Database["public"]["Enums"]["skill_key"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "autoevaluaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autoevaluaciones_skill_fkey"
            columns: ["skill"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["clave"]
          },
        ]
      }
      autoevaluaciones_historial: {
        Row: {
          calificacion: Database["public"]["Enums"]["skill_rating"]
          ciclo_id: string
          created_at: string
          evidencia: string
          fecha_envio: string | null
          persona_id: string
          skill: Database["public"]["Enums"]["skill_key"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calificacion: Database["public"]["Enums"]["skill_rating"]
          ciclo_id: string
          created_at?: string
          evidencia?: string
          fecha_envio?: string | null
          persona_id: string
          skill: Database["public"]["Enums"]["skill_key"]
          updated_at?: string
        }
        Update: {
          calificacion?: Database["public"]["Enums"]["skill_rating"]
          ciclo_id?: string
          created_at?: string
          evidencia?: string
          fecha_envio?: string | null
          persona_id?: string
          skill?: Database["public"]["Enums"]["skill_key"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "autoevaluaciones_historial_ciclo_id_fkey"
            columns: ["ciclo_id"]
            isOneToOne: false
            referencedRelation: "ciclos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autoevaluaciones_historial_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autoevaluaciones_historial_skill_fkey"
            columns: ["skill"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["clave"]
          },
        ]
      }
      bet_auditoria: {
        Row: {
          accion: string
          actor_id: string | null
          bet_id: string
          created_at: string
          detalle: NonNullable<Json>
          id: string
          persona_efectiva: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accion: string
          actor_id?: string | null
          bet_id: string
          created_at?: string
          detalle: NonNullable<Json>
          id?: string
          persona_efectiva?: string | null
          updated_at?: string
        }
        Update: {
          accion?: string
          actor_id?: string | null
          bet_id?: string
          created_at?: string
          detalle?: NonNullable<Json>
          id?: string
          persona_efectiva?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bet_auditoria_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
        ]
      }
      bet_eventos: {
        Row: {
          avances: NonNullable<Json>
          bet_id: string
          calificaciones: NonNullable<Json>
          cancelado: boolean
          comentarios: string
          created_at: string
          dia: number
          fecha: string
          id: string
          proximos_pasos: string
          registrado_por: string | null
          registro_fecha: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avances?: NonNullable<Json>
          bet_id: string
          calificaciones?: NonNullable<Json>
          cancelado?: boolean
          comentarios?: string
          created_at?: string
          dia: number
          fecha: string
          id?: string
          proximos_pasos?: string
          registrado_por?: string | null
          registro_fecha?: string | null
          tipo: string
          updated_at?: string
        }
        Update: {
          avances?: NonNullable<Json>
          bet_id?: string
          calificaciones?: NonNullable<Json>
          cancelado?: boolean
          comentarios?: string
          created_at?: string
          dia?: number
          fecha?: string
          id?: string
          proximos_pasos?: string
          registrado_por?: string | null
          registro_fecha?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bet_eventos_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
        ]
      }
      bet_recordatorios: {
        Row: {
          bet_id: string
          canal: string
          clave: string
          created_at: string
          fecha: string
          id: string
          mensaje_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bet_id: string
          canal: string
          clave: string
          created_at?: string
          fecha: string
          id?: string
          mensaje_id: string
          updated_at?: string
        }
        Update: {
          bet_id?: string
          canal?: string
          clave?: string
          created_at?: string
          fecha?: string
          id?: string
          mensaje_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bet_recordatorios_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
        ]
      }
      bets: {
        Row: {
          acciones: NonNullable<Json>
          acuerdos: string
          checkins: NonNullable<Json>
          cierre_fecha: string | null
          created_at: string
          decision_fecha: string
          duracion: number
          estado: string
          id: string
          iniciales: NonNullable<Json>
          inicio: string
          justificacion: string
          lider_id: string
          motivo: string | null
          objetivos: NonNullable<Json>
          objetivos_rol: NonNullable<Json>
          people_id: string
          persona_id: string
          plan: string
          propuesto_por: string | null
          resultado: string | null
          tipo: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          acciones?: NonNullable<Json>
          acuerdos?: string
          checkins?: NonNullable<Json>
          cierre_fecha?: string | null
          created_at?: string
          decision_fecha: string
          duracion?: number
          estado?: string
          id?: string
          iniciales: NonNullable<Json>
          inicio: string
          justificacion?: string
          lider_id: string
          motivo?: string | null
          objetivos: NonNullable<Json>
          objetivos_rol?: NonNullable<Json>
          people_id: string
          persona_id: string
          plan: string
          propuesto_por?: string | null
          resultado?: string | null
          tipo?: string
          updated_at?: string
          version?: number
        }
        Update: {
          acciones?: NonNullable<Json>
          acuerdos?: string
          checkins?: NonNullable<Json>
          cierre_fecha?: string | null
          created_at?: string
          decision_fecha?: string
          duracion?: number
          estado?: string
          id?: string
          iniciales?: NonNullable<Json>
          inicio?: string
          justificacion?: string
          lider_id?: string
          motivo?: string | null
          objetivos?: NonNullable<Json>
          objetivos_rol?: NonNullable<Json>
          people_id?: string
          persona_id?: string
          plan?: string
          propuesto_por?: string | null
          resultado?: string | null
          tipo?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "bets_lider_id_fkey"
            columns: ["lider_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_people_id_fkey"
            columns: ["people_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_propuesto_por_fkey"
            columns: ["propuesto_por"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
        ]
      }
      calibraciones: {
        Row: {
          calibrado_el: string | null
          calibrado_por: string | null
          created_at: string
          estado: string
          final_el: string | null
          listo_el: string
          persona_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calibrado_el?: string | null
          calibrado_por?: string | null
          created_at?: string
          estado: string
          final_el?: string | null
          listo_el?: string
          persona_id: string
          updated_at?: string
        }
        Update: {
          calibrado_el?: string | null
          calibrado_por?: string | null
          created_at?: string
          estado?: string
          final_el?: string | null
          listo_el?: string
          persona_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calibraciones_calibrado_por_fkey"
            columns: ["calibrado_por"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calibraciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
        ]
      }
      calibraciones_historial: {
        Row: {
          calibrado_el: string | null
          calibrado_por: string | null
          ciclo_id: string
          created_at: string
          estado: string
          final_el: string | null
          listo_el: string
          persona_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calibrado_el?: string | null
          calibrado_por?: string | null
          ciclo_id: string
          created_at?: string
          estado: string
          final_el?: string | null
          listo_el: string
          persona_id: string
          updated_at?: string
        }
        Update: {
          calibrado_el?: string | null
          calibrado_por?: string | null
          ciclo_id?: string
          created_at?: string
          estado?: string
          final_el?: string | null
          listo_el?: string
          persona_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calibraciones_historial_calibrado_por_fkey"
            columns: ["calibrado_por"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calibraciones_historial_ciclo_id_fkey"
            columns: ["ciclo_id"]
            isOneToOne: false
            referencedRelation: "ciclos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calibraciones_historial_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
        ]
      }
      ciclos: {
        Row: {
          abierto_el: string
          cerrado_el: string | null
          created_at: string
          estado: string
          id: string
          nombre: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abierto_el?: string
          cerrado_el?: string | null
          created_at?: string
          estado?: string
          id?: string
          nombre: string
          updated_at?: string
        }
        Update: {
          abierto_el?: string
          cerrado_el?: string | null
          created_at?: string
          estado?: string
          id?: string
          nombre?: string
          updated_at?: string
        }
        Relationships: []
      }
      conversaciones: {
        Row: {
          acuerdos: string
          compartida: boolean
          created_at: string
          fecha: string
          notas: string
          persona_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acuerdos?: string
          compartida?: boolean
          created_at?: string
          fecha: string
          notas: string
          persona_id: string
          updated_at?: string
        }
        Update: {
          acuerdos?: string
          compartida?: boolean
          created_at?: string
          fecha?: string
          notas?: string
          persona_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
        ]
      }
      conversaciones_historial: {
        Row: {
          acuerdos: string
          ciclo_id: string
          compartida: boolean
          created_at: string
          fecha: string
          notas: string
          persona_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acuerdos?: string
          ciclo_id: string
          compartida?: boolean
          created_at?: string
          fecha: string
          notas: string
          persona_id: string
          updated_at?: string
        }
        Update: {
          acuerdos?: string
          ciclo_id?: string
          compartida?: boolean
          created_at?: string
          fecha?: string
          notas?: string
          persona_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversaciones_historial_ciclo_id_fkey"
            columns: ["ciclo_id"]
            isOneToOne: false
            referencedRelation: "ciclos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversaciones_historial_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
        ]
      }
      estado_talento: {
        Row: {
          bet_inicio: string | null
          created_at: string
          persona_id: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bet_inicio?: string | null
          created_at?: string
          persona_id: string
          tipo: string
          updated_at?: string
        }
        Update: {
          bet_inicio?: string | null
          created_at?: string
          persona_id?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estado_talento_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluaciones: {
        Row: {
          calificacion: Database["public"]["Enums"]["skill_rating"]
          created_at: string
          evidencia: string
          persona_id: string
          skill: Database["public"]["Enums"]["skill_key"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calificacion: Database["public"]["Enums"]["skill_rating"]
          created_at?: string
          evidencia?: string
          persona_id: string
          skill: Database["public"]["Enums"]["skill_key"]
          updated_at?: string
        }
        Update: {
          calificacion?: Database["public"]["Enums"]["skill_rating"]
          created_at?: string
          evidencia?: string
          persona_id?: string
          skill?: Database["public"]["Enums"]["skill_key"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluaciones_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluaciones_skill_fkey"
            columns: ["skill"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["clave"]
          },
        ]
      }
      evaluaciones_historial: {
        Row: {
          calificacion: Database["public"]["Enums"]["skill_rating"]
          ciclo_id: string
          created_at: string
          evidencia: string
          persona_id: string
          skill: Database["public"]["Enums"]["skill_key"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calificacion: Database["public"]["Enums"]["skill_rating"]
          ciclo_id: string
          created_at?: string
          evidencia?: string
          persona_id: string
          skill: Database["public"]["Enums"]["skill_key"]
          updated_at?: string
        }
        Update: {
          calificacion?: Database["public"]["Enums"]["skill_rating"]
          ciclo_id?: string
          created_at?: string
          evidencia?: string
          persona_id?: string
          skill?: Database["public"]["Enums"]["skill_key"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluaciones_historial_ciclo_id_fkey"
            columns: ["ciclo_id"]
            isOneToOne: false
            referencedRelation: "ciclos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluaciones_historial_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluaciones_historial_skill_fkey"
            columns: ["skill"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["clave"]
          },
        ]
      }
      personas: {
        Row: {
          activa: boolean
          area: string
          created_at: string
          email: string
          id: string
          lider: string | null
          nivel: number
          nombre: string
          rol: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          area: string
          created_at?: string
          email: string
          id: string
          lider?: string | null
          nivel: number
          nombre: string
          rol: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          activa?: boolean
          area?: string
          created_at?: string
          email?: string
          id?: string
          lider?: string | null
          nivel?: number
          nombre?: string
          rol?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "personas_lider_fkey"
            columns: ["lider"]
            isOneToOne: false
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
        ]
      }
      skills: {
        Row: {
          be: string
          clave: Database["public"]["Enums"]["skill_key"]
          created_at: string
          ee: string
          me: string
          nivel: number
          nombre: string
          senal: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          be: string
          clave: Database["public"]["Enums"]["skill_key"]
          created_at?: string
          ee: string
          me: string
          nivel: number
          nombre: string
          senal: string
          updated_at?: string
        }
        Update: {
          be?: string
          clave?: Database["public"]["Enums"]["skill_key"]
          created_at?: string
          ee?: string
          me?: string
          nivel?: number
          nombre?: string
          senal?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          administra: boolean
          created_at: string
          id: string
          persona_id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string | null
          ve_talento: boolean
        }
        ComputedFields: never
        Insert: {
          administra?: boolean
          created_at?: string
          id?: string
          persona_id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string | null
          ve_talento?: boolean
        }
        Update: {
          administra?: boolean
          created_at?: string
          id?: string
          persona_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string | null
          ve_talento?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: true
            referencedRelation: "personas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      actual_persona: { Args: Record<PropertyKey, never>; Returns: string }
      admin_update_person: {
        Args: {
          new_area: string
          new_job: string
          new_leader: string
          new_level: number
          new_role: Database["public"]["Enums"]["app_role"]
          target: string
        }
        Returns: undefined
      }
      bet_action: { Args: { input: Json }; Returns: string }
      bet_contacts: { Args: Record<PropertyKey, never>; Returns: Json }
      calibration_action: {
        Args: { action: string; target: string }
        Returns: undefined
      }
      can_manage: { Args: { target: string }; Returns: boolean }
      cycle_action: {
        Args: { action: string; cycle_name: string }
        Returns: undefined
      }
      effective_persona: { Args: Record<PropertyKey, never>; Returns: string }
      feedback_shared: { Args: { target: string }; Returns: boolean }
      focus_skills: { Args: Record<PropertyKey, never>; Returns: string[] }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      in_team: { Args: { target: string }; Returns: boolean }
      people_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      set_talent_permission: {
        Args: { enabled: boolean; target: string }
        Returns: undefined
      }
      submit_self_evaluation: { Args: { target: string }; Returns: undefined }
      talent_allowed: { Args: { target: string }; Returns: boolean }
      viewer_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
    }
    Enums: {
      app_role: "superadmin" | "lider" | "colaborador"
      skill_key: "e2e" | "la" | "bfa" | "clr" | "d2d" | "c2c" | "cti"
      skill_rating: "BE" | "ME" | "EE"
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
      app_role: ["superadmin", "lider", "colaborador"],
      skill_key: ["e2e", "la", "bfa", "clr", "d2d", "c2c", "cti"],
      skill_rating: ["BE", "ME", "EE"],
    },
  },
} as const
