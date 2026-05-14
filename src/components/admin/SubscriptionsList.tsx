import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useUserSubscriptions, SubscriptionWithPlan } from "@/hooks/useUserSubscriptions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Pencil, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type FilterTab = "all" | "active" | "expired" | "cancelled";

const statusConfig: Record<string, { label: string; className: string }> = {
  active: { label: "نشط", className: "bg-green-500/20 text-green-500 border-green-500/30" },
  expired: { label: "منتهي", className: "bg-red-500/20 text-red-500 border-red-500/30" },
  cancelled: { label: "ملغي", className: "bg-yellow-500/20 text-yellow-500 border-yellow-500/30" },
  pending: { label: "قيد الانتظار", className: "bg-gray-500/20 text-gray-400 border-gray-500/30" },
};

const getRemaining = (endDate: string | null): string => {
  if (!endDate) return "—";
  const now = new Date();
  const end = new Date(endDate);
  const diff = end.getTime() - now.getTime();
  if (diff <= 0) return "منتهي";
  const days = Math.floor(diff / 86400000);
  return `${days} يوم`;
};

const callManageUsers = async (action: string, params: Record<string, any> = {}) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Not authenticated");

  const response = await supabase.functions.invoke("manage-users", {
    body: { action, ...params },
    headers: { Authorization: `Bearer ${session.access_token}` },
  });

  if (response.error) throw new Error(response.error.message);
  if (response.data?.error) throw new Error(response.data.error);
  return response.data;
};

const SubscriptionsList = () => {
  const { subscriptions, isLoading, updateSubscription } = useUserSubscriptions();

  const { data: usersData } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => callManageUsers("list"),
  });

  const userEmailMap = useMemo(() => {
    const map = new Map<string, string>();
    if (usersData?.users) {
      for (const u of usersData.users) {
        map.set(u.id, u.email);
      }
    }
    return map;
  }, [usersData]);

  const [filter, setFilter] = useState<FilterTab>("all");
  const [editTarget, setEditTarget] = useState<SubscriptionWithPlan | null>(null);
  const [editStatus, setEditStatus] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const filtered = useMemo(() => {
    if (filter === "all") return subscriptions;
    return subscriptions.filter((s) => s.status === filter);
  }, [subscriptions, filter]);

  const openEdit = (sub: SubscriptionWithPlan) => {
    setEditTarget(sub);
    setEditStatus(sub.status);
    setEditNotes(sub.notes ?? "");
  };

  const handleEdit = () => {
    if (!editTarget) return;
    updateSubscription.mutate(
      { id: editTarget.id, status: editStatus, notes: editNotes || null },
      { onSuccess: () => setEditTarget(null) }
    );
  };

  const tabs: { key: FilterTab; label: string }[] = [
    { key: "all", label: "الكل" },
    { key: "active", label: "نشط" },
    { key: "expired", label: "منتهي" },
    { key: "cancelled", label: "ملغي" },
  ];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>جميع الاشتراكات</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 border-b pb-2">
          {tabs.map((t) => (
            <Button
              key={t.key}
              variant={filter === t.key ? "default" : "ghost"}
              size="sm"
              onClick={() => setFilter(t.key)}
            >
              {t.label}
            </Button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">لا توجد اشتراكات</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">المستخدم</TableHead>
                <TableHead className="text-right">الباقة</TableHead>
                <TableHead className="text-right">تاريخ البداية</TableHead>
                <TableHead className="text-right">تاريخ النهاية</TableHead>
                <TableHead className="text-right">المتبقي</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((sub) => (
                <TableRow key={sub.id}>
                  <TableCell className="text-sm font-mono" dir="ltr">
                    {userEmailMap.get(sub.user_id) ?? sub.user_id.slice(0, 8) + "..."}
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
                  <TableCell className="text-sm">{getRemaining(sub.end_date)}</TableCell>
                  <TableCell>
                    <Badge className={statusConfig[sub.status]?.className ?? ""} variant="outline">
                      {statusConfig[sub.status]?.label ?? sub.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => openEdit(sub)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تعديل الاشتراك</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <label className="text-sm font-medium mb-1 block">الحالة</label>
              <Select value={editStatus} onValueChange={setEditStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">نشط</SelectItem>
                  <SelectItem value="expired">منتهي</SelectItem>
                  <SelectItem value="cancelled">ملغي</SelectItem>
                  <SelectItem value="pending">قيد الانتظار</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">ملاحظات</label>
              <Textarea
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                rows={3}
              />
            </div>
            <Button onClick={handleEdit} className="w-full" disabled={updateSubscription.isPending}>
              {updateSubscription.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin ml-2" />
              ) : (
                <Pencil className="h-4 w-4 ml-2" />
              )}
              حفظ التغييرات
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default SubscriptionsList;
