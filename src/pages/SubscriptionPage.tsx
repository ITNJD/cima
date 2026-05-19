import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Crown, Check, Loader2, LogIn, ArrowLeft } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

interface Plan {
  id: string;
  name: string;
  duration_days: number;
  price: number;
}

const SubscriptionPage = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  const { data: plans = [], isLoading: plansLoading } = useQuery({
    queryKey: ["public-plans"],
    queryFn: async () => {
      const { data } = await supabase
        .from("subscription_plans")
        .select("*")
        .eq("is_active", true)
        .order("price");
      return (data || []) as Plan[];
    },
  });

  // Fetch pending request count (limit user to one pending request)
  const { data: existingRequest } = useQuery({
    queryKey: ["my-pending-request", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data } = await supabase
        .from("subscription_requests")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "pending")
        .maybeSingle();
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: activeSub } = useQuery({
    queryKey: ["my-active-sub", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data } = await supabase
        .from("user_subscriptions")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active")
        .maybeSingle();
      return data;
    },
    enabled: !!user?.id,
  });

  const requestMutation = useMutation({
    mutationFn: async (planId: string) => {
      if (!user?.id) throw new Error("يجب تسجيل الدخول أولاً");
      const { error } = await supabase.from("subscription_requests").insert({
        user_id: user.id,
        request_type: "new",
        plan_id: planId,
        status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم إرسال طلب الاشتراك بنجاح، في انتظار موافقة الإدارة");
      setSelectedPlan(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="spinner-lg" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-6 p-4">
        <Crown className="h-20 w-20 text-gold" />
        <h1 className="text-3xl font-amiri font-bold text-gradient-gold">الاشتراكات</h1>
        <p className="text-muted-foreground">سجل الدخول أولاً لتتمكن من الاشتراك</p>
        <Button onClick={() => navigate("/auth")}>
          <LogIn className="ml-2 h-4 w-4" />
          تسجيل الدخول
        </Button>
      </div>
    );
  }

  if (activeSub) {
    const endDate = new Date(activeSub.end_date).toLocaleDateString("ar-EG");
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="flex flex-col items-center justify-center gap-6 p-4 pt-40">
          <Crown className="h-20 w-20 text-gold" />
          <h1 className="text-3xl font-amiri font-bold text-gradient-gold">اشتراكك نشط</h1>
          <p className="text-muted-foreground">اشتراكك ساري حتى {endDate}</p>
          <Button variant="outline" onClick={() => navigate("/")}>
            <ArrowLeft className="ml-2 h-4 w-4" />
            العودة للرئيسية
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  if (existingRequest) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="flex flex-col items-center justify-center gap-6 p-4 pt-40">
          <Crown className="h-20 w-20 text-gold" />
          <h1 className="text-3xl font-amiri font-bold text-gradient-gold">طلب قيد المراجعة</h1>
          <p className="text-muted-foreground">لديك طلب اشتراك سابق قيد الانتظار، سيتم إعلامك عند الموافقة</p>
          <Button variant="outline" onClick={() => navigate("/")}>
            <ArrowLeft className="ml-2 h-4 w-4" />
            العودة للرئيسية
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="pt-36 pb-20 px-4">
        <div className="container mx-auto max-w-4xl">
          <div className="text-center mb-12">
            <Crown className="h-16 w-16 text-gold mx-auto mb-4" />
            <h1 className="text-4xl font-amiri font-bold text-gradient-gold mb-2">اختر باقتك</h1>
            <p className="text-muted-foreground">اشترك واستمتع بكل محتوى المنصة</p>
          </div>

          {plansLoading ? (
            <div className="flex justify-center py-12">
              <div className="spinner" />
            </div>
          ) : plans.length === 0 ? (
            <p className="empty-state">لا توجد باقات متاحة حالياً</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {plans.map((plan) => (
                <Card
                  key={plan.id}
                  className={`relative cursor-pointer transition-all ${
                    selectedPlan === plan.id
                      ? "ring-2 ring-gold shadow-lg shadow-gold/20"
                      : "hover:shadow-md"
                  }`}
                  onClick={() => setSelectedPlan(plan.id)}
                >
                  <CardHeader>
                    <CardTitle className="text-center text-xl">{plan.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-center space-y-4">
                    <div className="text-4xl font-amiri font-bold text-gradient-gold">{plan.price} <span className="text-lg">ج.م</span></div>
                    <Badge variant="outline" className="text-base py-1 px-4">
                      {plan.duration_days} يوم
                    </Badge>
                    <ul className="text-right space-y-2 mt-4">
                      <li className="flex items-center gap-2 text-sm">
                        <Check className="h-4 w-4 text-gold shrink-0" />
                        مشاهدة جميع الأفلام
                      </li>
                      <li className="flex items-center gap-2 text-sm">
                        <Check className="h-4 w-4 text-gold shrink-0" />
                        ملفات الفنّانين
                      </li>
                      <li className="flex items-center gap-2 text-sm">
                        <Check className="h-4 w-4 text-gold shrink-0" />
                        المقالات الحصرية
                      </li>
                    </ul>
                    <Button
                      className="w-full mt-4"
                      variant={selectedPlan === plan.id ? "default" : "outline"}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlan(plan.id);
                      }}
                    >
                      {selectedPlan === plan.id ? "تم الاختيار" : "اختيار"}
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {selectedPlan && (
            <div className="text-center mt-8">
              <Button
                className="cinema-button text-lg px-12 py-6"
                onClick={() => requestMutation.mutate(selectedPlan)}
                disabled={requestMutation.isPending}
              >
                {requestMutation.isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin ml-2" />
                ) : (
                  <Crown className="h-5 w-5 ml-2" />
                )}
                طلب الاشتراك
              </Button>
              <p className="text-sm text-muted-foreground mt-2">سيتم مراجعة طلبك من قبل الإدارة</p>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default SubscriptionPage;
