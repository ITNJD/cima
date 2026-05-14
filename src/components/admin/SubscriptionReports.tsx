import { useState, useMemo } from "react";
import { useUserSubscriptions } from "@/hooks/useUserSubscriptions";
import { useSubscriptionPlans } from "@/hooks/useSubscriptionPlans";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Download, DollarSign, Users, Calendar, Loader2 } from "lucide-react";

const statusColors: Record<string, string> = {
  active: "bg-green-500/20 text-green-500 border-green-500/30",
  expired: "bg-red-500/20 text-red-500 border-red-500/30",
  cancelled: "bg-yellow-500/20 text-yellow-500 border-yellow-500/30",
  pending: "bg-gray-500/20 text-gray-400 border-gray-500/30",
};

const statusLabels: Record<string, string> = {
  active: "نشط",
  expired: "منتهي",
  cancelled: "ملغي",
  pending: "قيد الانتظار",
};

const SubscriptionReports = () => {
  const { subscriptions, isLoading } = useUserSubscriptions();
  const { plans } = useSubscriptionPlans();

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");

  const filtered = useMemo(() => {
    return subscriptions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (planFilter !== "all" && s.plan_id !== planFilter) return false;
      if (dateFrom && s.start_date && new Date(s.start_date) < new Date(dateFrom)) return false;
      if (dateTo && s.start_date && new Date(s.start_date) > new Date(dateTo + "T23:59:59")) return false;
      return true;
    });
  }, [subscriptions, statusFilter, planFilter, dateFrom, dateTo]);

  const totalActive = useMemo(
    () => subscriptions.filter((s) => s.status === "active").length,
    [subscriptions]
  );

  const totalRevenue = useMemo(
    () =>
      subscriptions
        .filter((s) => s.status === "active")
        .reduce((sum, s) => sum + (s.paid_amount ?? 0), 0),
    [subscriptions]
  );

  const monthlyRevenue = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    return subscriptions
      .filter((s) => s.status === "active" && s.start_date && s.start_date >= startOfMonth)
      .reduce((sum, s) => sum + (s.paid_amount ?? 0), 0);
  }, [subscriptions]);

  const handleExport = () => {
    const headers = ["المستخدم", "الباقة", "تاريخ البداية", "تاريخ النهاية", "المبلغ", "الحالة"];
    const rows = filtered.map((s) => [
      s.user_id,
      s.plan?.name ?? "",
      s.start_date ? new Date(s.start_date).toLocaleDateString("ar-EG") : "",
      s.end_date ? new Date(s.end_date).toLocaleDateString("ar-EG") : "",
      s.paid_amount?.toString() ?? "0",
      statusLabels[s.status] ?? s.status,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `subscription-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("تم تصدير التقرير بنجاح");
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>تقارير الاشتراكات</CardTitle>
        <Button variant="outline" className="gap-2" onClick={handleExport}>
          <Download className="h-4 w-4" />
          تصدير CSV
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="bg-green-500/20 p-2 rounded-full">
                <Users className="h-5 w-5 text-green-500" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">الاشتراكات النشطة</p>
                <p className="text-2xl font-bold">{totalActive}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="bg-gold/20 p-2 rounded-full">
                <DollarSign className="h-5 w-5 text-gold" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">إجمالي الإيرادات</p>
                <p className="text-2xl font-bold">{totalRevenue.toFixed(2)} $</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="bg-blue-500/20 p-2 rounded-full">
                <Calendar className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">إيرادات هذا الشهر</p>
                <p className="text-2xl font-bold">{monthlyRevenue.toFixed(2)} $</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">من تاريخ</label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">إلى تاريخ</label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">الحالة</label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">الكل</SelectItem>
                <SelectItem value="active">نشط</SelectItem>
                <SelectItem value="expired">منتهي</SelectItem>
                <SelectItem value="cancelled">ملغي</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">الباقة</label>
            <Select value={planFilter} onValueChange={setPlanFilter}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الباقات</SelectItem>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">لا توجد نتائج</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">المستخدم</TableHead>
                <TableHead className="text-right">الباقة</TableHead>
                <TableHead className="text-right">تاريخ البداية</TableHead>
                <TableHead className="text-right">تاريخ النهاية</TableHead>
                <TableHead className="text-right">المبلغ</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((sub) => (
                <TableRow key={sub.id}>
                  <TableCell className="text-sm font-mono" dir="ltr">
                    {sub.user_id.slice(0, 8)}...
                  </TableCell>
                  <TableCell className="text-sm">{sub.plan?.name ?? "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {sub.start_date
                      ? new Date(sub.start_date).toLocaleDateString("ar-EG")
                      : "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {sub.end_date
                      ? new Date(sub.end_date).toLocaleDateString("ar-EG")
                      : "—"}
                  </TableCell>
                  <TableCell className="text-sm">{sub.paid_amount?.toFixed(2) ?? "0.00"} $</TableCell>
                  <TableCell>
                    <Badge className={statusColors[sub.status] ?? ""} variant="outline">
                      {statusLabels[sub.status] ?? sub.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
};

export default SubscriptionReports;
