import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useActiveSubscription } from "@/hooks/useActiveSubscription";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Crown, User, LogIn, Loader2 } from "lucide-react";

interface MembershipGateProps {
  children: ReactNode;
}

const MembershipGate = ({ children }: MembershipGateProps) => {
  const { user, loading: authLoading } = useAuth();
  const { data: subscription, isLoading: subLoading } = useActiveSubscription();

  if (authLoading || subLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center py-20">
        <Card className="p-12 text-center max-w-md">
          <User className="h-16 w-16 text-gold mx-auto mb-6" />
          <h2 className="text-2xl font-bold mb-4">محتوى الأعضاء</h2>
          <p className="text-muted-foreground mb-8">
            لتشوف بقية البيانات لازم تسجيل عضوية
          </p>
          <div className="flex flex-col gap-3">
            <Link to="/auth">
              <Button className="cinema-button w-full">
                <LogIn className="ml-2 h-4 w-4" />
                تسجيل الدخول
              </Button>
            </Link>
            <p className="text-xs text-muted-foreground">
              ليس لديك حساب؟ <Link to="/auth" className="text-gold hover:underline">أنشئ حساب جديد</Link>
            </p>
          </div>
        </Card>
      </div>
    );
  }

  if (!subscription || subscription.status !== "active") {
    return (
      <div className="flex items-center justify-center py-20">
        <Card className="p-12 text-center max-w-md">
          <Crown className="h-16 w-16 text-gold mx-auto mb-6" />
          <h2 className="text-2xl font-amiri font-bold text-gradient-gold mb-2">هذا المحتوى للمشتركين فقط</h2>
          <p className="text-muted-foreground mb-4">
            اشترك الآن للوصول إلى جميع الأفلام والفنانين والمقالات الحصرية
          </p>
          {subscription?.status === "expired" && (
            <p className="text-red-400 text-sm mb-2">اشتراكك السابق قد انتهى</p>
          )}
          <Link to="/subscribe">
            <Button className="cinema-button w-full">
              <Crown className="ml-2 h-4 w-4" />
              اشترك الآن
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};

export default MembershipGate;
