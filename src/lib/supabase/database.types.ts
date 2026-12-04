type TableDefinition<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: TableDefinition<{
        id: string;
        full_name: string;
        role: "admin" | "responsable";
        active: boolean;
        created_at: string;
      }>;
      sections: TableDefinition<{
        id: string;
        name: string;
        created_at: string;
      }>;
      levels: TableDefinition<{
        id: string;
        section_id: string;
        name: string;
        color: string;
        position: number;
        created_at: string;
      }>;
      responsable_levels: TableDefinition<{
        profile_id: string;
        level_id: string;
        assigned_at: string;
      }>;
      members: TableDefinition<{
        id: string;
        full_name: string;
        birth_date: string | null;
        sex: string | null;
        guardian_name: string | null;
        guardian_phone: string | null;
        notes: string | null;
        level_id: string;
        member_kind: "responsable" | "member";
        email: string | null;
        profile_id: string | null;
        responsable_id: string | null;
        entry_date: string;
        photo_url: string | null;
        archived_at: string | null;
        created_at: string;
        updated_at: string;
      }>;
      finance_entries: TableDefinition<{
        id: string;
        responsable_id: string;
        member_id: string | null;
        entry_date: string;
        label: string;
        category: "cotisation" | "assurance" | "participation" | "autre";
        kind: "debit" | "credit";
        amount: number;
        created_by: string;
        created_at: string;
        updated_at: string;
      }>;
      activities: TableDefinition<{
        id: string;
        title: string;
        starts_on: string;
        ends_on: string | null;
        location: string | null;
        description: string | null;
        fee: number | null;
        scope: "all" | "selected" | "own";
        created_by: string;
        created_by_role: "admin" | "responsable";
        created_at: string;
        updated_at: string;
      }>;
      activity_levels: TableDefinition<{
        activity_id: string;
        level_id: string;
      }>;
      activity_participants: TableDefinition<{
        activity_id: string;
        member_id: string;
        attended: boolean;
        marked_by: string | null;
        marked_at: string | null;
      }>;
      audit_log: TableDefinition<{
        id: string;
        actor_id: string | null;
        table_name: string;
        record_id: string;
        operation: "INSERT" | "UPDATE" | "DELETE";
        changed_fields: string[];
        created_at: string;
      }>;
    };
    Views: Record<string, never>;
    Functions: {
      create_activity_with_levels: {
        Args: {
          p_title: string;
          p_starts_on: string;
          p_ends_on: string | null;
          p_location: string | null;
          p_description: string | null;
          p_fee: number | null;
          p_scope: "all" | "selected" | "own";
          p_level_ids: string[];
        };
        Returns: string;
      };
      get_finance_summary: {
        Args: Record<string, never>;
        Returns: {
          total_credit: number;
          total_debit: number;
          balance: number;
        }[];
      };
    };
    Enums: {
      app_role: "admin" | "responsable";
      entry_kind: "debit" | "credit";
      entry_category: "cotisation" | "assurance" | "participation" | "autre";
      activity_scope: "all" | "selected" | "own";
    };
    CompositeTypes: Record<string, never>;
  };
};
