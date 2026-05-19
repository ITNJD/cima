import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useActiveSubscription } from "@/hooks/useActiveSubscription";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Crown, LogIn, Loader2 } from "lucide-react";

interface SubscriptionGateProps {
  children: ReactNode;
  fallback?: ReactNode;
}

const SubscriptionGate = ({ children, fallback }: SubscriptionGateProps) => {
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
          <Crown className="h-16 w-16 text-gold mx-auto mb-6" />
          <h2 className="text-2xl font-bold mb-4">المحتوى محمي</h2>
          <p className="text-muted-foreground mb-8">
            يجب تسجيل الدخول أولاً لمشاهدة هذا المحتوى
          </p>
          <Link to="/auth">
            <Button className="cinema-button">
              <LogIn className="ml-2 h-4 w-4" />
              تسجيل الدخول
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (!subscription || subscription.status !== "active") {
    return fallback ? (
      <>{fallback}</>
    ) : (
      <div className="flex items-center justify-center py-20">
        <Card className="p-12 text-center max-w-md">
          <Crown className="h-16 w-16 text-gold mx-auto mb-6" />
          <h2 className="text-2xl font-amiri font-bold text-gradient-gold mb-2">هذا المحتوى للمشتركين فقط</h2>
          <p className="text-muted-foreground mb-2">
            اشترك الآن للوصول إلى جميع الأفلام والفنانين والمقالات الحصرية
          </p>
          {subscription?.status === "expired" && (
            <p className="text-red-400 text-sm mb-4">اشتراكك السابق قد انتهى</p>
          )}
          <Link to="/subscribe">
            <Button className="cinema-button">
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

export default SubscriptionGate;
