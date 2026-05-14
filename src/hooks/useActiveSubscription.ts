import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface ActiveSubscription {
  id: string;
  user_id: string;
  plan_id: string;
  status: string;
  start_date: string;
  end_date: string;
  paid_amount: number;
  plan: { name: string } | null;
}

export const useActiveSubscription = () => {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["active-subscription", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;

      const { data, error } = await supabase
        .from("user_subscriptions")
        .select("*, subscription_plans(name)")
        .eq("user_id", user.id)
        .eq("status", "active")
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;

      const sub = data as any;
      const now = new Date();
      const end = new Date(sub.end_date);

      if (end < now) {
        await supabase
          .from("user_subscriptions")
          .update({ status: "expired" })
          .eq("id", sub.id);

        const { data: plans } = await supabase
          .from("subscription_plans")
          .select("name")
          .eq("id", sub.plan_id)
          .single();
        return {
          ...sub,
          status: "expired",
          plan: plans || null,
        } as ActiveSubscription;
      }

      return {
        ...sub,
        plan: sub.subscription_plans || null,
      } as ActiveSubscription;
    },
    enabled: !!user?.id,
  });
};
