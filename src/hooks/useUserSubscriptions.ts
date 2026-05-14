import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface UserSubscription {
  id: string;
  user_id: string;
  plan_id: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  paid_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  duration_days: number;
  price: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionWithPlan extends UserSubscription {
  plan: SubscriptionPlan | null;
}

export const useUserSubscriptions = () => {
  const queryClient = useQueryClient();

  const { data: subscriptions = [], isLoading } = useQuery({
    queryKey: ["user-subscriptions"],
    queryFn: async () => {
      const { data: subs, error } = await supabase
        .from("user_subscriptions")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const typedSubs = subs as UserSubscription[];

      const planIds = [...new Set(typedSubs.map((s) => s.plan_id).filter(Boolean))];

      const { data: plansData, error: plansError } = await supabase
        .from("subscription_plans")
        .select("*")
        .in("id", planIds);

      if (plansError) throw plansError;

      const plansMap = new Map<string, SubscriptionPlan>();
      for (const plan of plansData as SubscriptionPlan[]) {
        plansMap.set(plan.id, plan);
      }

      return typedSubs.map((sub) => ({
        ...sub,
        plan: plansMap.get(sub.plan_id) ?? null,
      })) as SubscriptionWithPlan[];
    },
  });

  const addSubscription = useMutation({
    mutationFn: async (data: {
      user_id: string;
      plan_id: string;
      status: string;
      start_date?: string;
      end_date?: string;
      paid_amount: number;
      notes?: string;
    }) => {
      const { error } = await supabase.from("user_subscriptions").insert(data);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-subscriptions"] });
      toast.success("تم إضافة الاشتراك بنجاح");
    },
    onError: () => toast.error("حدث خطأ أثناء إضافة الاشتراك"),
  });

  const updateSubscription = useMutation({
    mutationFn: async ({ id, ...rest }: Partial<UserSubscription> & { id: string }) => {
      const { error } = await supabase.from("user_subscriptions").update(rest).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-subscriptions"] });
      toast.success("تم تحديث الاشتراك بنجاح");
    },
    onError: () => toast.error("حدث خطأ أثناء تحديث الاشتراك"),
  });

  return { subscriptions, isLoading, addSubscription, updateSubscription };
};
