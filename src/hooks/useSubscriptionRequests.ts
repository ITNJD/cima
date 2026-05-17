import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface SubscriptionRequest {
  id: string;
  user_id: string;
  request_type: "new" | "renewal";
  plan_id: string | null;
  status: "pending" | "approved" | "rejected";
  admin_notes: string | null;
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

export interface RequestWithDetails extends SubscriptionRequest {
  user_email: string | null;
  user_name: string | null;
  plan_name: string | null;
}

const fetchUsers = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return new Map<string, { email: string; name: string }>();

  const response = await supabase.functions.invoke("manage-users", {
    body: { action: "list" },
    headers: { Authorization: `Bearer ${session.access_token}` },
  });

  if (response.error || response.data?.error) return new Map();

  const userMap = new Map<string, { email: string; name: string }>();
  for (const u of response.data.users ?? []) {
    userMap.set(u.id, { email: u.email, name: u.name || "" });
  }
  return userMap;
};

export const useSubscriptionRequests = () => {
  const queryClient = useQueryClient();

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["subscription-requests"],
    queryFn: async () => {
      const { data: reqs, error } = await supabase
        .from("subscription_requests")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const typedReqs = reqs as SubscriptionRequest[];

      const planIds = [...new Set(typedReqs.map((r) => r.plan_id).filter(Boolean) as string[])];

      const planResult = planIds.length > 0
        ? await supabase.from("subscription_plans").select("id, name").in("id", planIds)
        : { data: [], error: null };

      if (planResult.error) throw planResult.error;

      const planMap = new Map<string, string>();
      for (const p of planResult.data ?? []) {
        planMap.set(p.id, p.name);
      }

      const userMap = await fetchUsers();

      return typedReqs.map((r) => ({
        ...r,
        user_email: userMap.get(r.user_id)?.email ?? null,
        user_name: userMap.get(r.user_id)?.name ?? null,
        plan_name: r.plan_id ? planMap.get(r.plan_id) ?? null : null,
      })) as RequestWithDetails[];
    },
  });

  const createRequest = useMutation({
    mutationFn: async (data: {
      user_id: string;
      request_type: "new" | "renewal";
      plan_id?: string;
    }) => {
      const { error } = await supabase.from("subscription_requests").insert({
        user_id: data.user_id,
        request_type: data.request_type,
        plan_id: data.plan_id ?? null,
        status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscription-requests"] });
      toast.success("تم إرسال الطلب بنجاح");
    },
    onError: () => toast.error("حدث خطأ أثناء إرسال الطلب"),
  });

  const approveRequest = useMutation({
    mutationFn: async ({ requestId, paid_amount }: { requestId: string; paid_amount?: number }) => {
      const { data: requestData, error: requestError } = await supabase
        .from("subscription_requests")
        .select("*")
        .eq("id", requestId)
        .single();

      if (requestError || !requestData) throw requestError ?? new Error("الطلب غير موجود");

      const req = requestData as SubscriptionRequest;

      if (!req.plan_id) throw new Error("الطلب لا يحتوي على باقة");

      const { data: planData, error: planError } = await supabase
        .from("subscription_plans")
        .select("*")
        .eq("id", req.plan_id)
        .single();

      if (planError || !planData) throw planError ?? new Error("الباقة غير موجودة");

      const plan = planData as SubscriptionPlan;

      const now = new Date().toISOString();
      const endDate = new Date(Date.now() + plan.duration_days * 86400000).toISOString();

      const { error: updateError } = await supabase
        .from("subscription_requests")
        .update({ status: "approved" })
        .eq("id", requestId);

      if (updateError) throw updateError;

      const { error: subError } = await supabase.from("user_subscriptions").insert({
        user_id: req.user_id,
        plan_id: req.plan_id,
        status: "active",
        start_date: now,
        end_date: endDate,
        paid_amount: paid_amount ?? plan.price,
        notes: null,
      });

      if (subError) throw subError;

      const { data: existingRole, error: roleCheckError } = await supabase
        .from("user_roles")
        .select("id")
        .eq("user_id", req.user_id)
        .eq("role", "user")
        .maybeSingle();

      if (roleCheckError) throw roleCheckError;

      if (!existingRole) {
        const { error: roleError } = await supabase.from("user_roles").insert({
          user_id: req.user_id,
          role: "user",
        });

        if (roleError) throw roleError;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscription-requests"] });
      queryClient.invalidateQueries({ queryKey: ["user-subscriptions"] });
      toast.success("تم الموافقة على الطلب بنجاح");
    },
    onError: () => toast.error("حدث خطأ أثناء الموافقة على الطلب"),
  });

  const rejectRequest = useMutation({
    mutationFn: async ({ requestId, admin_notes }: { requestId: string; admin_notes?: string }) => {
      const { error } = await supabase
        .from("subscription_requests")
        .update({ status: "rejected", admin_notes: admin_notes ?? null })
        .eq("id", requestId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscription-requests"] });
      toast.success("تم رفض الطلب بنجاح");
    },
    onError: () => toast.error("حدث خطأ أثناء رفض الطلب"),
  });

  return { requests, isLoading, createRequest, approveRequest, rejectRequest };
};
