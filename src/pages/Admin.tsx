import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useUserRole";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Film, Users, LogOut, Shield, Newspaper, FileText, Settings, Database, UserCog, Globe, CreditCard } from "lucide-react";
import { toast } from "sonner";
import AdminMovies from "@/components/admin/AdminMovies";
import AdminArtists from "@/components/admin/AdminArtists";
import NewsTickerManager from "@/components/admin/NewsTickerManager";
import ContentManager from "@/components/admin/ContentManager";
import ApiSettingsManager from "@/components/admin/ApiSettingsManager";
import DatabaseExport from "@/components/admin/DatabaseExport";
import MembersManager from "@/components/admin/MembersManager";
import SiteSettingsManager from "@/components/admin/SiteSettingsManager";
import SubscriptionPlansManager from "@/components/admin/SubscriptionPlansManager";
import SubscriptionRequestsManager from "@/components/admin/SubscriptionRequestsManager";
import SubscriptionsList from "@/components/admin/SubscriptionsList";
import SubscriptionReports from "@/components/admin/SubscriptionReports";

const SUPER_ADMIN_EMAILS = ["michaelmounir396@gmail.com", "it@newjerseyegypt.com"];

const Admin = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const { isAdmin, isLoading: roleLoading } = useIsAdmin();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("movies");

  const canAccess = (user?.email && SUPER_ADMIN_EMAILS.includes(user.email)) || isAdmin;

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/auth");
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (!authLoading && !roleLoading && user && !canAccess) {
      toast.error("غير مصرح لك بالوصول لهذه الصفحة");
      navigate("/");
    }
  }, [user, authLoading, roleLoading, canAccess, navigate]);

  const handleSignOut = async () => {
    await signOut();
    toast.success("تم تسجيل الخروج بنجاح");
    navigate("/");
  };

  if (authLoading || roleLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!user || !canAccess) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background" dir="rtl">
      {/* Header */}
      <header className="bg-card border-b border-border sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8 text-primary" />
            <div>
              <h1 className="text-xl font-bold">لوحة التحكم</h1>
              <p className="text-sm text-muted-foreground">{user.email}</p>
            </div>
            {isAdmin && (
              <span className="bg-primary/20 text-primary px-2 py-1 rounded text-xs">
                مسؤول
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => navigate("/")}>
              العودة للموقع
            </Button>
            <Button variant="destructive" onClick={handleSignOut}>
              <LogOut className="ml-2 h-4 w-4" />
              تسجيل الخروج
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full max-w-5xl grid-cols-9">
            <TabsTrigger value="movies" className="flex items-center gap-2">
              <Film className="h-4 w-4" />
              الأفلام
            </TabsTrigger>
            <TabsTrigger value="artists" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              الفنانين
            </TabsTrigger>
            <TabsTrigger value="members" className="flex items-center gap-2">
              <UserCog className="h-4 w-4" />
              الأعضاء
            </TabsTrigger>
            <TabsTrigger value="subscriptions" className="flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              الاشتراكات
            </TabsTrigger>
            <TabsTrigger value="news" className="flex items-center gap-2">
              <Newspaper className="h-4 w-4" />
              الأخبار
            </TabsTrigger>
            <TabsTrigger value="content" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              المحتوى
            </TabsTrigger>
            <TabsTrigger value="settings" className="flex items-center gap-2">
              <Globe className="h-4 w-4" />
              الموقع
            </TabsTrigger>
            <TabsTrigger value="api" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              إعدادات API
            </TabsTrigger>
            <TabsTrigger value="export" className="flex items-center gap-2">
              <Database className="h-4 w-4" />
              إدارة البيانات
            </TabsTrigger>
          </TabsList>

          <TabsContent value="movies">
            <AdminMovies />
          </TabsContent>

          <TabsContent value="artists">
            <AdminArtists />
          </TabsContent>

          <TabsContent value="members">
            <MembersManager />
          </TabsContent>

          <TabsContent value="subscriptions">
            <Tabs defaultValue="plans" className="space-y-6">
              <TabsList>
                <TabsTrigger value="plans">الباقات</TabsTrigger>
                <TabsTrigger value="requests">الطلبات</TabsTrigger>
                <TabsTrigger value="list">الاشتراكات</TabsTrigger>
                <TabsTrigger value="reports">التقارير</TabsTrigger>
              </TabsList>
              <TabsContent value="plans">
                <SubscriptionPlansManager />
              </TabsContent>
              <TabsContent value="requests">
                <SubscriptionRequestsManager />
              </TabsContent>
              <TabsContent value="list">
                <SubscriptionsList />
              </TabsContent>
              <TabsContent value="reports">
                <SubscriptionReports />
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="news">
            <NewsTickerManager />
          </TabsContent>

          <TabsContent value="content">
            <ContentManager />
          </TabsContent>

          <TabsContent value="settings">
            <SiteSettingsManager />
          </TabsContent>

          <TabsContent value="api">
            <ApiSettingsManager />
          </TabsContent>

          <TabsContent value="export">
            <DatabaseExport />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Admin;
