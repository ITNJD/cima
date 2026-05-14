import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface SubscriptionPlan {
  id: string;
  name: string;
  duration_days: number;
  price: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const useSubscriptionPlans = () => {
  const queryClient = useQueryClient();

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ["subscription-plans"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscription_plans")
        .select("*")
        .order("price");
      if (error) throw error;
      return data as SubscriptionPlan[];
    },
  });

  const addPlan = useMutation({
    mutationFn: async ({ name, duration_days, price }: { name: string; duration_days: number; price: number }) => {
      const { error } = await supabase.from("subscription_plans").insert({ name, duration_days, price });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscription-plans"] });
      toast.success("تم إضافة الباقة بنجاح");
    },
    onError: () => toast.error("حدث خطأ أثناء إضافة الباقة"),
  });

  const updatePlan = useMutation({
    mutationFn: async ({ id, name, duration_days, price, is_active }: Partial<SubscriptionPlan> & { id: string }) => {
      const { error } = await supabase.from("subscription_plans").update({ name, duration_days, price, is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscription-plans"] });
      toast.success("تم تحديث الباقة بنجاح");
    },
    onError: () => toast.error("حدث خطأ أثناء تحديث الباقة"),
  });

  const deletePlan = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("subscription_plans").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscription-plans"] });
      toast.success("تم حذف الباقة بنجاح");
    },
    onError: () => toast.error("حدث خطأ أثناء حذف الباقة"),
  });

  return { plans, isLoading, addPlan, updatePlan, deletePlan };
};
