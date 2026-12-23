export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      admin_audit_events: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_is_admin: boolean;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string;
          entity_type: string;
          id: number;
          new_status: string | null;
          old_status: string | null;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          action?: string;
          actor_id?: string | null;
          actor_is_admin?: boolean;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id: string;
          entity_type: string;
          id?: never;
          new_status?: string | null;
          old_status?: string | null;
          reason?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_is_admin?: boolean;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string;
          entity_type?: string;
          id?: never;
          new_status?: string | null;
          old_status?: string | null;
          reason?: string | null;
        };
        Relationships: [];
      };
      article_categories: {
        Row: {
          article_id: string;
          category_id: string;
        };
        ComputedFields: never;
        Insert: {
          article_id: string;
          category_id: string;
        };
        Update: {
          article_id?: string;
          category_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "article_categories_article_id_fkey";
            columns: ["article_id"];
            isOneToOne: false;
            referencedRelation: "articles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "article_categories_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      articles: {
        Row: {
          body: NonNullable<Json>;
          byline: string | null;
          cover_alt: string | null;
          cover_path: string | null;
          created_at: string;
          excerpt: string;
          id: string;
          organization_id: string | null;
          published_at: string | null;
          seo_description: string | null;
          seo_title: string | null;
          slug: string;
          status: Database["public"]["Enums"]["article_status"];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body?: NonNullable<Json>;
          byline?: string | null;
          cover_alt?: string | null;
          cover_path?: string | null;
          created_at?: string;
          excerpt?: string;
          id?: string;
          organization_id?: string | null;
          published_at?: string | null;
          seo_description?: string | null;
          seo_title?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["article_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: NonNullable<Json>;
          byline?: string | null;
          cover_alt?: string | null;
          cover_path?: string | null;
          created_at?: string;
          excerpt?: string;
          id?: string;
          organization_id?: string | null;
          published_at?: string | null;
          seo_description?: string | null;
          seo_title?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["article_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "articles_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          image_alt: string | null;
          image_path: string | null;
          is_active: boolean;
          name: string;
          parent_id: string | null;
          seo_description: string | null;
          seo_title: string | null;
          short_name: string | null;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          image_alt?: string | null;
          image_path?: string | null;
          is_active?: boolean;
          name: string;
          parent_id?: string | null;
          seo_description?: string | null;
          seo_title?: string | null;
          short_name?: string | null;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          image_alt?: string | null;
          image_path?: string | null;
          is_active?: boolean;
          name?: string;
          parent_id?: string | null;
          seo_description?: string | null;
          seo_title?: string | null;
          short_name?: string | null;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      listing_authorship: {
        Row: {
          created_by: string | null;
          listing_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_by?: string | null;
          listing_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_by?: string | null;
          listing_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "listing_authorship_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "listing_authorship_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: true;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "listing_authorship_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      listing_images: {
        Row: {
          alt_text: string;
          created_at: string;
          id: string;
          listing_id: string;
          path: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          alt_text: string;
          created_at?: string;
          id?: string;
          listing_id: string;
          path: string;
          sort_order?: number;
        };
        Update: {
          alt_text?: string;
          created_at?: string;
          id?: string;
          listing_id?: string;
          path?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "listing_images_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
        ];
      };
      listing_offers: {
        Row: {
          countries: string[];
          created_at: string;
          currency: string;
          delivery_time: string;
          is_active: boolean;
          listing_id: string;
          price: number;
          returns_policy: string;
          shipping_cost: number;
          stock: number;
          tax_note: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          countries: string[];
          created_at?: string;
          currency: string;
          delivery_time: string;
          is_active?: boolean;
          listing_id: string;
          price: number;
          returns_policy: string;
          shipping_cost: number;
          stock: number;
          tax_note: string;
          updated_at?: string;
        };
        Update: {
          countries?: string[];
          created_at?: string;
          currency?: string;
          delivery_time?: string;
          is_active?: boolean;
          listing_id?: string;
          price?: number;
          returns_policy?: string;
          shipping_cost?: number;
          stock?: number;
          tax_note?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listing_offers_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: true;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
        ];
      };
      listings: {
        Row: {
          category_id: string;
          city: string | null;
          condition: Database["public"]["Enums"]["listing_condition"];
          country_code: string;
          created_at: string;
          currency: string | null;
          description: string;
          features: string;
          id: string;
          indicative_price: number | null;
          is_demo: boolean;
          lead_time: string | null;
          manufacturer: string | null;
          model: string | null;
          organization_id: string;
          origin: string | null;
          price_visibility: Database["public"]["Enums"]["price_visibility"];
          province: string | null;
          published_at: string | null;
          quantity: number | null;
          search_terms: string;
          search_vector: unknown;
          seo_description: string | null;
          seo_title: string | null;
          slug: string;
          specifications: NonNullable<Json>;
          status: Database["public"]["Enums"]["listing_status"];
          title: string;
          updated_at: string;
          video_url: string | null;
          warranty: string | null;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          city?: string | null;
          condition: Database["public"]["Enums"]["listing_condition"];
          country_code: string;
          created_at?: string;
          currency?: string | null;
          description: string;
          features?: string;
          id?: string;
          indicative_price?: number | null;
          is_demo?: boolean;
          lead_time?: string | null;
          manufacturer?: string | null;
          model?: string | null;
          organization_id: string;
          origin?: string | null;
          price_visibility?: Database["public"]["Enums"]["price_visibility"];
          province?: string | null;
          published_at?: string | null;
          quantity?: number | null;
          search_terms?: string;
          search_vector?: never;
          seo_description?: string | null;
          seo_title?: string | null;
          slug: string;
          specifications?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["listing_status"];
          title: string;
          updated_at?: string;
          video_url?: string | null;
          warranty?: string | null;
          year?: number | null;
        };
        Update: {
          category_id?: string;
          city?: string | null;
          condition?: Database["public"]["Enums"]["listing_condition"];
          country_code?: string;
          created_at?: string;
          currency?: string | null;
          description?: string;
          features?: string;
          id?: string;
          indicative_price?: number | null;
          is_demo?: boolean;
          lead_time?: string | null;
          manufacturer?: string | null;
          model?: string | null;
          organization_id?: string;
          origin?: string | null;
          price_visibility?: Database["public"]["Enums"]["price_visibility"];
          province?: string | null;
          published_at?: string | null;
          quantity?: number | null;
          search_terms?: string;
          search_vector?: never;
          seo_description?: string | null;
          seo_title?: string | null;
          slug?: string;
          specifications?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["listing_status"];
          title?: string;
          updated_at?: string;
          video_url?: string | null;
          warranty?: string | null;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "listings_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "listings_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_decisions: {
        Row: {
          created_at: string;
          decision: string;
          id: string;
          listing_id: string | null;
          organization_id: string;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decision: string;
          id?: string;
          listing_id?: string | null;
          organization_id: string;
          reason?: string | null;
        };
        Update: {
          created_at?: string;
          decision?: string;
          id?: string;
          listing_id?: string | null;
          organization_id?: string;
          reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "moderation_decisions_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "moderation_decisions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          article_id: string | null;
          created_at: string;
          id: string;
          kind: string;
          listing_id: string | null;
          order_id: string | null;
          organization_id: string;
          outcome: string | null;
          read_at: string | null;
          recipient_id: string;
          rfq_id: string | null;
          side: Database["public"]["Enums"]["rfq_party"];
        };
        ComputedFields: never;
        Insert: {
          article_id?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          listing_id?: string | null;
          order_id?: string | null;
          organization_id: string;
          outcome?: string | null;
          read_at?: string | null;
          recipient_id: string;
          rfq_id?: string | null;
          side: Database["public"]["Enums"]["rfq_party"];
        };
        Update: {
          article_id?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          listing_id?: string | null;
          order_id?: string | null;
          organization_id?: string;
          outcome?: string | null;
          read_at?: string | null;
          recipient_id?: string;
          rfq_id?: string | null;
          side?: Database["public"]["Enums"]["rfq_party"];
        };
        Relationships: [
          {
            foreignKeyName: "notifications_article_id_fkey";
            columns: ["article_id"];
            isOneToOne: false;
            referencedRelation: "articles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_rfq_id_fkey";
            columns: ["rfq_id"];
            isOneToOne: false;
            referencedRelation: "rfqs";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          attention: string | null;
          buyer_id: string;
          cancelled_by: string | null;
          created_at: string;
          currency: string;
          delivery_time: string;
          expires_at: string;
          id: string;
          listing_id: string;
          listing_title: string;
          organization_id: string;
          paid_at: string | null;
          payment_ref: string | null;
          price: number;
          quantity: number;
          reference: string;
          refund_requested_at: string | null;
          request_key: string;
          returns_policy: string;
          ship_address: string;
          ship_city: string;
          ship_company: string | null;
          ship_country: string;
          ship_name: string;
          ship_phone: string;
          ship_postcode: string | null;
          ship_region: string | null;
          shipping_cost: number;
          status: Database["public"]["Enums"]["order_status"];
          tax_note: string;
          total: number;
          tracking: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attention?: string | null;
          buyer_id: string;
          cancelled_by?: string | null;
          created_at?: string;
          currency: string;
          delivery_time: string;
          expires_at?: string;
          id?: string;
          listing_id: string;
          listing_title: string;
          organization_id: string;
          paid_at?: string | null;
          payment_ref?: string | null;
          price: number;
          quantity: number;
          reference?: string;
          refund_requested_at?: string | null;
          request_key: string;
          returns_policy: string;
          ship_address: string;
          ship_city: string;
          ship_company?: string | null;
          ship_country: string;
          ship_name: string;
          ship_phone: string;
          ship_postcode?: string | null;
          ship_region?: string | null;
          shipping_cost: number;
          status?: Database["public"]["Enums"]["order_status"];
          tax_note: string;
          total?: never;
          tracking?: string | null;
          updated_at?: string;
        };
        Update: {
          attention?: string | null;
          buyer_id?: string;
          cancelled_by?: string | null;
          created_at?: string;
          currency?: string;
          delivery_time?: string;
          expires_at?: string;
          id?: string;
          listing_id?: string;
          listing_title?: string;
          organization_id?: string;
          paid_at?: string | null;
          payment_ref?: string | null;
          price?: number;
          quantity?: number;
          reference?: string;
          refund_requested_at?: string | null;
          request_key?: string;
          returns_policy?: string;
          ship_address?: string;
          ship_city?: string;
          ship_company?: string | null;
          ship_country?: string;
          ship_name?: string;
          ship_phone?: string;
          ship_postcode?: string | null;
          ship_region?: string | null;
          shipping_cost?: number;
          status?: Database["public"]["Enums"]["order_status"];
          tax_note?: string;
          total?: never;
          tracking?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orders_buyer_id_fkey";
            columns: ["buyer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_details: {
        Row: {
          business_address: string | null;
          company_email: string | null;
          company_email_verified_at: string | null;
          contact_name: string | null;
          contact_phone: string | null;
          contact_role: string | null;
          created_at: string;
          license_required: boolean;
          organization_id: string;
          registration_key: string | null;
          registration_number: string | null;
          show_email: boolean;
          show_phone: boolean;
          submitted_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_address?: string | null;
          company_email?: string | null;
          company_email_verified_at?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          contact_role?: string | null;
          created_at?: string;
          license_required?: boolean;
          organization_id: string;
          registration_key?: never;
          registration_number?: string | null;
          show_email?: boolean;
          show_phone?: boolean;
          submitted_at?: string | null;
          updated_at?: string;
        };
        Update: {
          business_address?: string | null;
          company_email?: string | null;
          company_email_verified_at?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          contact_role?: string | null;
          created_at?: string;
          license_required?: boolean;
          organization_id?: string;
          registration_key?: never;
          registration_number?: string | null;
          show_email?: boolean;
          show_phone?: boolean;
          submitted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_details_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_files: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          organization_id: string;
          path: string;
          review_note: string | null;
          review_status: string;
          reviewed_at: string | null;
          title: string;
          wants_public: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          organization_id: string;
          path: string;
          review_note?: string | null;
          review_status?: string;
          reviewed_at?: string | null;
          title: string;
          wants_public?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          organization_id?: string;
          path?: string;
          review_note?: string | null;
          review_status?: string;
          reviewed_at?: string | null;
          title?: string;
          wants_public?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "organization_files_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_invitations: {
        Row: {
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          organization_id: string;
          role: Database["public"]["Enums"]["member_role"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          organization_id: string;
          role?: Database["public"]["Enums"]["member_role"];
        };
        Update: {
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          organization_id?: string;
          role?: Database["public"]["Enums"]["member_role"];
        };
        Relationships: [
          {
            foreignKeyName: "organization_invitations_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_invitations_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_links: {
        Row: {
          created_at: string;
          id: string;
          organization_id: string;
          platform: string;
          review_note: string | null;
          review_status: string;
          reviewed_at: string | null;
          url: string;
          wants_public: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          organization_id: string;
          platform: string;
          review_note?: string | null;
          review_status?: string;
          reviewed_at?: string | null;
          url: string;
          wants_public?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          organization_id?: string;
          platform?: string;
          review_note?: string | null;
          review_status?: string;
          reviewed_at?: string | null;
          url?: string;
          wants_public?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "organization_links_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          organization_id: string;
          role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          organization_id: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          organization_id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          approved_at: string | null;
          city: string | null;
          country_code: string;
          created_at: string;
          id: string;
          is_demo: boolean;
          name: string;
          province: string | null;
          seo_description: string | null;
          seo_title: string | null;
          slug: string;
          status: Database["public"]["Enums"]["organization_status"];
          summary: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          city?: string | null;
          country_code?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          name: string;
          province?: string | null;
          seo_description?: string | null;
          seo_title?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["organization_status"];
          summary?: string;
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          city?: string | null;
          country_code?: string;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          name?: string;
          province?: string | null;
          seo_description?: string | null;
          seo_title?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["organization_status"];
          summary?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          company_name: string | null;
          country_code: string | null;
          created_at: string;
          full_name: string | null;
          id: string;
          intent: Database["public"]["Enums"]["account_intent"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_name?: string | null;
          country_code?: string | null;
          created_at?: string;
          full_name?: string | null;
          id: string;
          intent?: Database["public"]["Enums"]["account_intent"];
          updated_at?: string;
        };
        Update: {
          company_name?: string | null;
          country_code?: string | null;
          created_at?: string;
          full_name?: string | null;
          id?: string;
          intent?: Database["public"]["Enums"]["account_intent"];
          updated_at?: string;
        };
        Relationships: [];
      };
      rfq_messages: {
        Row: {
          body: string;
          created_at: string;
          currency: string | null;
          id: string;
          kind: Database["public"]["Enums"]["rfq_message_kind"];
          lead_time: string | null;
          price: number | null;
          rfq_id: string;
          sender_id: string;
          sender_party: Database["public"]["Enums"]["rfq_party"];
          valid_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          currency?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["rfq_message_kind"];
          lead_time?: string | null;
          price?: number | null;
          rfq_id: string;
          sender_id: string;
          sender_party: Database["public"]["Enums"]["rfq_party"];
          valid_until?: string | null;
        };
        Update: {
          body?: string;
          created_at?: string;
          currency?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["rfq_message_kind"];
          lead_time?: string | null;
          price?: number | null;
          rfq_id?: string;
          sender_id?: string;
          sender_party?: Database["public"]["Enums"]["rfq_party"];
          valid_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "rfq_messages_rfq_id_fkey";
            columns: ["rfq_id"];
            isOneToOne: false;
            referencedRelation: "rfqs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rfq_messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      rfqs: {
        Row: {
          buyer_id: string;
          created_at: string;
          destination_country: string;
          id: string;
          last_message_at: string;
          last_message_by: Database["public"]["Enums"]["rfq_party"];
          listing_id: string;
          listing_title: string;
          message: string;
          organization_id: string;
          quantity: number;
          reference: string;
          status: Database["public"]["Enums"]["rfq_status"];
          target_timeline: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          buyer_id: string;
          created_at?: string;
          destination_country: string;
          id?: string;
          last_message_at?: string;
          last_message_by?: Database["public"]["Enums"]["rfq_party"];
          listing_id: string;
          listing_title: string;
          message: string;
          organization_id: string;
          quantity: number;
          reference?: string;
          status?: Database["public"]["Enums"]["rfq_status"];
          target_timeline: string;
          updated_at?: string;
        };
        Update: {
          buyer_id?: string;
          created_at?: string;
          destination_country?: string;
          id?: string;
          last_message_at?: string;
          last_message_by?: Database["public"]["Enums"]["rfq_party"];
          listing_id?: string;
          listing_title?: string;
          message?: string;
          organization_id?: string;
          quantity?: number;
          reference?: string;
          status?: Database["public"]["Enums"]["rfq_status"];
          target_timeline?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rfqs_buyer_id_fkey";
            columns: ["buyer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rfqs_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rfqs_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_favorites: {
        Row: {
          created_at: string;
          organization_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          organization_id: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          organization_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_favorites_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_favorites_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_follows: {
        Row: {
          created_at: string;
          organization_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          organization_id: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          organization_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_follows_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_follows_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_settings: {
        Row: {
          id: boolean;
          license_required: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          license_required?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          license_required?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_access: { Args: Record<PropertyKey, never>; Returns: string };
      admin_analytics: {
        Args: { from_day: string; to_day: string };
        Returns: Json;
      };
      admin_article_views: {
        Args: { from_day: string; to_day: string };
        Returns: {
          id: string;
          opened_machine: number;
          opened_quote: number;
          title: string;
          views: number;
          visits: number;
        }[];
      };
      admin_cancel_owner_invite: {
        Args: { organization_id: string; reason: string };
        Returns: undefined;
      };
      admin_find_people: {
        Args: { page?: number; search?: string };
        Returns: {
          companies: Json;
          company_name: string;
          country_code: string;
          email: string;
          full_name: string;
          is_administrator: boolean;
          is_confirmed: boolean;
          joined_at: string;
          last_sign_in_at: string;
          total: number;
          user_id: string;
        }[];
      };
      admin_invite_owner: {
        Args: { email: string; organization_id: string; reason: string };
        Returns: string;
      };
      admin_owner_invite: {
        Args: { organization_id: string };
        Returns: {
          created_at: string;
          email: string;
          expires_at: string;
        }[];
      };
      admin_remove_member: {
        Args: { organization_id: string; reason: string; user_id: string };
        Returns: undefined;
      };
      admin_request_refund: {
        Args: { order_id: string; reason: string };
        Returns: undefined;
      };
      admin_require_license: {
        Args: { reason: string; required: boolean };
        Returns: undefined;
      };
      admin_review_company: {
        Args: {
          action: string;
          organization_id: string;
          reason: string;
          seen_at: string;
        };
        Returns: undefined;
      };
      admin_review_item: {
        Args: {
          approve: boolean;
          item_id: string;
          item_type: string;
          reason: string;
        };
        Returns: undefined;
      };
      admin_review_listing: {
        Args: {
          action: string;
          listing_id: string;
          reason: string;
          seen_at: string;
        };
        Returns: undefined;
      };
      admin_save_article: {
        Args: { article_id: string; category_ids: string[]; input: Json };
        Returns: string;
      };
      admin_save_offer: {
        Args: { input: Json; listing: string; reason: string };
        Returns: undefined;
      };
      admin_set_article_cover: {
        Args: { alt: string; article_id: string; path: string };
        Returns: undefined;
      };
      admin_set_article_status: {
        Args: { action: string; article_id: string };
        Returns: undefined;
      };
      admin_set_listing_owner: {
        Args: { listing_id: string; organization_id: string; reason: string };
        Returns: undefined;
      };
      admin_set_listing_status: {
        Args: { action: string; listing_id: string; reason: string };
        Returns: undefined;
      };
      admin_set_member: {
        Args: {
          email: string;
          member_role: Database["public"]["Enums"]["member_role"];
          organization_id: string;
          reason: string;
        };
        Returns: undefined;
      };
      admin_set_order_status: {
        Args: {
          order_id: string;
          reason: string;
          status: Database["public"]["Enums"]["order_status"];
          tracking?: string;
        };
        Returns: undefined;
      };
      admin_set_organization_status: {
        Args: { action: string; organization_id: string; reason: string };
        Returns: undefined;
      };
      admin_set_rfq_status: {
        Args: {
          reason: string;
          rfq_id: string;
          status: Database["public"]["Enums"]["rfq_status"];
        };
        Returns: undefined;
      };
      admin_settle_order: {
        Args: { order_id: string; reason: string };
        Returns: undefined;
      };
      admin_user_emails: {
        Args: { user_ids: string[] };
        Returns: {
          email: string;
          user_id: string;
        }[];
      };
      answer_invitation: {
        Args: { accept: boolean; invitation_id: string };
        Returns: undefined;
      };
      cancel_invitation: {
        Args: { invitation_id: string };
        Returns: undefined;
      };
      cancel_order: { Args: { order_id: string }; Returns: undefined };
      change_member: {
        Args: {
          member_role: Database["public"]["Enums"]["member_role"];
          organization_id: string;
          user_id: string;
        };
        Returns: undefined;
      };
      claim_company: { Args: { code: string }; Returns: string };
      company_contact: {
        Args: { organization_id: string };
        Returns: {
          email: string;
          phone: string;
        }[];
      };
      company_gaps: { Args: { organization_id: string }; Returns: string[] };
      company_people: {
        Args: { organization_id: string };
        Returns: {
          email: string;
          full_name: string;
          joined_at: string;
          member_role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        }[];
      };
      current_slug: {
        Args: { entity: string; old_slug: string };
        Returns: string;
      };
      current_user_is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      invite_member: {
        Args: {
          email: string;
          member_role: Database["public"]["Enums"]["member_role"];
          organization_id: string;
        };
        Returns: undefined;
      };
      listing_filter_options: {
        Args: Record<PropertyKey, never>;
        Returns: {
          manufacturers: string[];
          provinces: string[];
        }[];
      };
      listing_sales: {
        Args: { listing_ids: string[] };
        Returns: {
          countries: string[];
          currency: string;
          delivery_time: string;
          is_available: boolean;
          listing_id: string;
          price: number;
          returns_policy: string;
          shipping_cost: number;
          tax_note: string;
        }[];
      };
      mark_notifications_read: {
        Args: {
          record_id?: string;
          record_side?: Database["public"]["Enums"]["rfq_party"];
        };
        Returns: number;
      };
      my_invitations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          company_name: string;
          expires_at: string;
          id: string;
          member_role: Database["public"]["Enums"]["member_role"];
        }[];
      };
      record_page_view: {
        Args: {
          came_from?: string;
          device_kind?: string;
          page_path: string;
          visit: string;
        };
        Returns: undefined;
      };
      record_payment: {
        Args: { payload: string; signature: string };
        Returns: string;
      };
      record_results: {
        Args: {
          search?: string;
          shown: string[];
          total?: number;
          visit: string;
        };
        Returns: undefined;
      };
      register_company: {
        Args: { city: string; name: string; province: string; summary: string };
        Returns: string;
      };
      review_listing: {
        Args: {
          decision: Database["public"]["Enums"]["listing_status"];
          listing_id: string;
          reason?: string;
        };
        Returns: undefined;
      };
      review_organization: {
        Args: {
          decision: Database["public"]["Enums"]["organization_status"];
          organization_id: string;
          reason?: string;
        };
        Returns: undefined;
      };
      rfq_parties: {
        Args: { rfq_ids: string[] };
        Returns: {
          buyer_company: string;
          buyer_country: string;
          buyer_name: string;
          rfq_id: string;
          supplier_name: string;
        }[];
      };
      rfq_status_history: {
        Args: { rfq_id: string };
        Returns: {
          changed_by: string;
          created_at: string;
          id: number;
          new_status: string;
        }[];
      };
      same_products: {
        Args: {
          condition: Database["public"]["Enums"]["listing_condition"];
          manufacturer: string;
          model: string;
          organization: string;
          title: string;
        };
        Returns: {
          id: string;
          status: Database["public"]["Enums"]["listing_status"];
          title: string;
        }[];
      };
      save_company: {
        Args: { input: Json; organization_id: string };
        Returns: string;
      };
      start_order: { Args: { input: Json; listing: string }; Returns: string };
      submit_company: { Args: { organization_id: string }; Returns: undefined };
      tidy_orders: { Args: Record<PropertyKey, never>; Returns: undefined };
      withdraw_company: {
        Args: { organization_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      account_intent: "buyer" | "supplier";
      article_status: "draft" | "published" | "archived";
      listing_condition: "new" | "used" | "refurbished";
      listing_status:
        | "draft"
        | "submitted"
        | "approved"
        | "rejected"
        | "suspended"
        | "archived";
      member_role: "owner" | "member";
      order_status:
        | "awaiting_payment"
        | "paid"
        | "preparing"
        | "shipped"
        | "delivered"
        | "cancelled"
        | "refunded";
      organization_status:
        | "draft"
        | "pending"
        | "changes_requested"
        | "approved"
        | "rejected"
        | "suspended";
      price_visibility: "quote_only" | "indicative";
      rfq_message_kind: "message" | "quote";
      rfq_party: "buyer" | "supplier";
      rfq_status: "open" | "replied" | "negotiating" | "closed" | "cancelled";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      account_intent: ["buyer", "supplier"],
      article_status: ["draft", "published", "archived"],
      listing_condition: ["new", "used", "refurbished"],
      listing_status: [
        "draft",
        "submitted",
        "approved",
        "rejected",
        "suspended",
        "archived",
      ],
      member_role: ["owner", "member"],
      order_status: [
        "awaiting_payment",
        "paid",
        "preparing",
        "shipped",
        "delivered",
        "cancelled",
        "refunded",
      ],
      organization_status: [
        "draft",
        "pending",
        "changes_requested",
        "approved",
        "rejected",
        "suspended",
      ],
      price_visibility: ["quote_only", "indicative"],
      rfq_message_kind: ["message", "quote"],
      rfq_party: ["buyer", "supplier"],
      rfq_status: ["open", "replied", "negotiating", "closed", "cancelled"],
    },
  },
} as const;
