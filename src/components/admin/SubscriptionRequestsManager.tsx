import { useState, useMemo } from "react";
import { useSubscriptionRequests, RequestWithDetails } from "@/hooks/useSubscriptionRequests";
import { useSubscriptionPlans } from "@/hooks/useSubscriptionPlans";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Check, X, Clock, Loader2 } from "lucide-react";

type TabType = "new" | "renewal";

const SubscriptionRequestsManager = () => {
  const { requests, isLoading: reqsLoading, approveRequest, rejectRequest } = useSubscriptionRequests();
  const { plans } = useSubscriptionPlans();

  const [tab, setTab] = useState<TabType>("new");

  const [approveTarget, setApproveTarget] = useState<RequestWithDetails | null>(null);
  const [paidAmount, setPaidAmount] = useState("");

  const [rejectTarget, setRejectTarget] = useState<RequestWithDetails | null>(null);
  const [adminNotes, setAdminNotes] = useState("");

  const pendingNew = useMemo(
    () => requests.filter((r) => r.request_type === "new" && r.status === "pending"),
    [requests]
  );
  const pendingRenewal = useMemo(
    () => requests.filter((r) => r.request_type === "renewal" && r.status === "pending"),
    [requests]
  );

  const approvedCount = useMemo(
    () => requests.filter((r) => r.status === "approved").length,
    [requests]
  );
  const rejectedCount = useMemo(
    () => requests.filter((r) => r.status === "rejected").length,
    [requests]
  );

  const currentRequests = tab === "new" ? pendingNew : pendingRenewal;

  const openApprove = (req: RequestWithDetails) => {
    const plan = plans.find((p) => p.id === req.plan_id);
    setPaidAmount(plan ? String(plan.price) : "0");
    setApproveTarget(req);
  };

  const handleApprove = () => {
    if (!approveTarget) return;
    approveRequest.mutate({ requestId: approveTarget.id, paid_amount: parseFloat(paidAmount) || undefined });
    setApproveTarget(null);
  };

  const openReject = (req: RequestWithDetails) => {
    setAdminNotes("");
    setRejectTarget(req);
  };

  const handleReject = () => {
    if (!rejectTarget) return;
    rejectRequest.mutate({ requestId: rejectTarget.id, admin_notes: adminNotes || undefined });
    setRejectTarget(null);
  };

  const requestTypeBadge = (type: string) => (
    <Badge variant={type === "new" ? "default" : "secondary"}>
      {type === "new" ? "جديد" : "تجديد"}
    </Badge>
  );

  const statusBadge = (status: string) => {
    const map: Record<string, { className: string; label: string }> = {
      pending: { className: "status-pending", label: "قيد الانتظار" },
      approved: { className: "status-active", label: "مقبول" },
      rejected: { className: "status-expired", label: "مرفوض" },
    };
    const s = map[status] ?? { className: "status-pending", label: status };
    return <Badge className={s.className} variant="outline">{s.label}</Badge>;
  };

  const approveDialogPlan = approveTarget
    ? plans.find((p) => p.id === approveTarget.plan_id)
    : null;

  const calculatedEndDate = approveDialogPlan
    ? new Date(Date.now() + approveDialogPlan.duration_days * 86400000).toLocaleDateString("ar-EG")
    : "—";

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>طلبات الاشتراك</CardTitle>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Check className="h-3 w-3 text-green-500" />
            مقبول: {approvedCount}
          </span>
          <span className="flex items-center gap-1">
            <X className="h-3 w-3 text-red-500" />
            مرفوض: {rejectedCount}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 border-b pb-2">
          <Button
            variant={tab === "new" ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab("new")}
          >
            جديد ({pendingNew.length})
          </Button>
          <Button
            variant={tab === "renewal" ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab("renewal")}
          >
            تجديد ({pendingRenewal.length})
          </Button>
        </div>

        {reqsLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : currentRequests.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">لا توجد طلبات</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">النوع</TableHead>
                <TableHead className="text-right">الاسم</TableHead>
                <TableHead className="text-right">البريد الإلكتروني</TableHead>
                <TableHead className="text-right">الباقة</TableHead>
                <TableHead className="text-right">التاريخ</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentRequests.map((req) => (
                <TableRow key={req.id}>
                  <TableCell>{requestTypeBadge(req.request_type)}</TableCell>
                  <TableCell className="text-sm font-medium">{req.user_name || "—"}</TableCell>
                  <TableCell className="text-sm font-mono" dir="ltr">{req.user_email ?? "—"}</TableCell>
                  <TableCell className="text-sm">{req.plan_name ?? "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(req.created_at).toLocaleDateString("ar-EG")}
                  </TableCell>
                  <TableCell>{statusBadge(req.status)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button size="sm" className="gap-1" onClick={() => openApprove(req)}>
                        <Check className="h-3 w-3" />
                        موافقة
                      </Button>
                      <Button size="sm" variant="destructive" className="gap-1" onClick={() => openReject(req)}>
                        <X className="h-3 w-3" />
                        رفض
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!approveTarget} onOpenChange={(open) => !open && setApproveTarget(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تأكيد الموافقة على الطلب</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            {approveDialogPlan && (
              <div className="space-y-2 bg-muted p-3 rounded-lg text-sm">
                <p><strong>الباقة:</strong> {approveDialogPlan.name}</p>
                <p><strong>المدة:</strong> {approveDialogPlan.duration_days} يوم</p>
                <p><strong>تاريخ الانتهاء المتوقع:</strong> {calculatedEndDate}</p>
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1 block">المبلغ المدفوع</label>
              <Input
                type="number"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>
            <Button
              onClick={handleApprove}
              className="w-full"
              disabled={approveRequest.isPending}
            >
              {approveRequest.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin ml-2" />
              ) : (
                <Check className="h-4 w-4 ml-2" />
              )}
              تأكيد الموافقة
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejectTarget} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>رفض الطلب</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <label className="text-sm font-medium mb-1 block">ملاحظات المشرف</label>
              <Textarea
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="سبب الرفض..."
                rows={3}
              />
            </div>
            <Button
              onClick={handleReject}
              variant="destructive"
              className="w-full"
              disabled={rejectRequest.isPending}
            >
              {rejectRequest.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin ml-2" />
              ) : (
                <X className="h-4 w-4 ml-2" />
              )}
              تأكيد الرفض
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default SubscriptionRequestsManager;
