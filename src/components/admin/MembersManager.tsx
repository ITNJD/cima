import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { UserPlus, Trash2, Shield, User, Loader2, CreditCard, Pencil, CheckCircle } from "lucide-react";

interface ManagedUser {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  role: string;
  email_confirmed_at: string | null;
  name: string;
}

interface SubInfo {
  status: string;
  plan_name: string;
  end_date: string | null;
}

const callManageUsers = async (action: string, params: Record<string, any> = {}) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Not authenticated");

  const response = await supabase.functions.invoke("manage-users", {
    body: { action, ...params },
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
  });

  if (response.error) throw new Error(response.error.message);
  if (response.data?.error) throw new Error(response.data.error);
  return response.data;
};

const MembersManager = () => {
  const queryClient = useQueryClient();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("user");

  const { data: usersData, isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => callManageUsers("list"),
  });

  const users: ManagedUser[] = usersData?.users || [];

  const { data: subscriptionRows } = useQuery({
    queryKey: ["user-subscriptions"],
    queryFn: async () => {
      const { data } = await supabase
        .from("user_subscriptions")
        .select("*, subscription_plans(name)")
        .order("created_at", { ascending: false });
      return data || [];
    },
  });

  const subMap = useMemo(() => {
    const map = new Map<string, SubInfo[]>();
    for (const row of subscriptionRows ?? []) {
      const info: SubInfo = {
        status: (row as any).status,
        plan_name: (row as any).subscription_plans?.name ?? "",
        end_date: (row as any).end_date,
      };
      const existing = map.get((row as any).user_id) || [];
      existing.push(info);
      map.set((row as any).user_id, existing);
    }
    return map;
  }, [subscriptionRows]);

  const { data: plans } = useQuery({
    queryKey: ["subscription-plans"],
    queryFn: async () => {
      const { data } = await supabase.from("subscription_plans").select("*").eq("is_active", true).order("price");
      return data || [];
    },
  });

  const [subTarget, setSubTarget] = useState<ManagedUser | null>(null);
  const [subPlanId, setSubPlanId] = useState("");
  const [subPaid, setSubPaid] = useState("");

  const addSubMutation = useMutation({
    mutationFn: async ({ userId, planId, paidAmount }: { userId: string; planId: string; paidAmount: number }) => {
      const { data: plan } = await supabase.from("subscription_plans").select("*").eq("id", planId).single();
      if (!plan) throw new Error("الباقة غير موجودة");
      const p = plan as any;
      const now = new Date().toISOString();
      const end = new Date(Date.now() + p.duration_days * 86400000).toISOString();
      const { error } = await supabase.from("user_subscriptions").insert({
        user_id: userId, plan_id: planId, status: "active",
        start_date: now, end_date: end, paid_amount: paidAmount,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-subscriptions"] });
      toast.success("تم إضافة الاشتراك بنجاح");
      setSubTarget(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const createUserMutation = useMutation({
    mutationFn: (params: { email: string; password: string; role: string }) =>
      callManageUsers("create_user", params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("تم إنشاء العضو بنجاح");
      setShowAddDialog(false);
      setNewEmail("");
      setNewPassword("");
      setNewRole("user");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const setRoleMutation = useMutation({
    mutationFn: (params: { userId: string; role: string }) =>
      callManageUsers("set_role", params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("تم تحديث الصلاحية");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (userId: string) =>
      callManageUsers("delete_user", { userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("تم حذف العضو");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const confirmEmailMutation = useMutation({
    mutationFn: (userId: string) =>
      callManageUsers("update_user", { userId, confirm_email: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("تم تفعيل البريد الإلكتروني");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const [editTarget, setEditTarget] = useState<ManagedUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");

  const updateUserMutation = useMutation({
    mutationFn: (params: { userId: string; email?: string; password?: string; name?: string }) =>
      callManageUsers("update_user", params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("تم تحديث بيانات العضو");
      setEditTarget(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const openEdit = (user: ManagedUser) => {
    setEditTarget(user);
    setEditName(user.name || "");
    setEditEmail(user.email);
    setEditPassword("");
  };

  const handleEditSave = () => {
    if (!editTarget) return;
    const params: any = { userId: editTarget.id };
    if (editName !== (editTarget.name || "")) params.name = editName;
    if (editEmail !== editTarget.email) params.email = editEmail;
    if (editPassword) params.password = editPassword;
    if (Object.keys(params).length <= 1) { toast.error("لم يتم تغيير أي بيانات"); return; }
    updateUserMutation.mutate(params);
  };

  const subStatusBadge = (subs: SubInfo[] | undefined) => {
    if (!subs || subs.length === 0)
      return <Badge variant="outline" className="text-muted-foreground">لا يوجد اشتراك</Badge>;

    const active = subs.find((s) => s.status === "active");
    if (active) {
      const endDate = active.end_date ? new Date(active.end_date).toLocaleDateString("ar-EG") : "";
      return (
        <div className="flex flex-col gap-0.5">
          <Badge className="bg-green-500/20 text-green-500 border-green-500/30">نشط</Badge>
          <span className="text-xs text-muted-foreground">{active.plan_name}</span>
          {endDate && <span className="text-xs text-muted-foreground">حتى {endDate}</span>}
        </div>
      );
    }

    const expired = subs.find((s) => s.status === "expired");
    if (expired)
      return <Badge variant="destructive" className="text-xs">منتهي</Badge>;

    const pending = subs.find((s) => s.status === "pending");
    if (pending)
      return <Badge variant="secondary" className="text-xs">قيد الانتظار</Badge>;

    return <Badge variant="outline" className="text-muted-foreground">{subs[0].status}</Badge>;
  };

  const handleCreateUser = () => {
    if (!newEmail || !newPassword) {
      toast.error("البريد الإلكتروني وكلمة المرور مطلوبان");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
      return;
    }
    createUserMutation.mutate({ email: newEmail, password: newPassword, role: newRole });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          إدارة الأعضاء والصلاحيات
        </CardTitle>
        <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
          <DialogTrigger asChild>
            <Button className="flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              إضافة عضو جديد
            </Button>
          </DialogTrigger>
          <DialogContent dir="rtl">
            <DialogHeader>
              <DialogTitle>إضافة عضو جديد</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div>
                <label className="text-sm font-medium mb-1 block">البريد الإلكتروني</label>
                <Input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="email@example.com"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">كلمة المرور</label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="كلمة المرور (6 أحرف على الأقل)"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">الصلاحية</label>
                <Select value={newRole} onValueChange={setNewRole}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">عضو عادي</SelectItem>
                    <SelectItem value="admin">مسؤول</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button 
                onClick={handleCreateUser} 
                className="w-full"
                disabled={createUserMutation.isPending}
              >
                {createUserMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin ml-2" />
                ) : (
                  <UserPlus className="h-4 w-4 ml-2" />
                )}
                إنشاء العضو
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : users.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">لا يوجد أعضاء</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">البريد الإلكتروني</TableHead>
                <TableHead className="text-right">الاسم</TableHead>
                <TableHead className="text-right">الصلاحية</TableHead>
                <TableHead className="text-right">الاشتراك</TableHead>
                <TableHead className="text-right">تاريخ التسجيل</TableHead>
                <TableHead className="text-right">آخر دخول</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell dir="ltr" className="text-left font-mono text-sm">
                    {u.email}
                  </TableCell>
                  <TableCell className="text-sm">{u.name || "—"}</TableCell>
                  <TableCell>
                    <Select
                      value={u.role}
                      onValueChange={(role) => setRoleMutation.mutate({ userId: u.id, role })}
                    >
                      <SelectTrigger className="w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="user">
                          <span className="flex items-center gap-1">
                            <User className="h-3 w-3" /> عضو عادي
                          </span>
                        </SelectItem>
                        <SelectItem value="admin">
                          <span className="flex items-center gap-1">
                            <Shield className="h-3 w-3" /> مسؤول
                          </span>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>{subStatusBadge(subMap.get(u.id))}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(u.created_at).toLocaleDateString("ar-EG")}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {u.last_sign_in_at
                      ? new Date(u.last_sign_in_at).toLocaleDateString("ar-EG")
                      : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.email_confirmed_at ? "default" : "secondary"}>
                      {u.email_confirmed_at ? "مفعّل" : "غير مفعّل"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(u)} title="تعديل">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {!u.email_confirmed_at && (
                        <Button variant="ghost" size="icon" onClick={() => confirmEmailMutation.mutate(u.id)} title="تفعيل البريد" className="text-green-500 hover:text-green-400">
                          <CheckCircle className="h-4 w-4" />
                        </Button>
                      )}
                      {(!subMap.get(u.id)?.some((s) => s.status === "active")) && (
                        <Button
                          variant="ghost" size="icon"
                          onClick={() => { setSubTarget(u); setSubPlanId(""); setSubPaid(""); }}
                          title="إضافة اشتراك"
                        >
                          <CreditCard className="h-4 w-4 text-gold" />
                        </Button>
                      )}
                      <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent dir="rtl">
                        <AlertDialogHeader>
                          <AlertDialogTitle>حذف العضو</AlertDialogTitle>
                          <AlertDialogDescription>
                            هل أنت متأكد من حذف {u.email}؟ لا يمكن التراجع عن هذا الإجراء.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="flex-row-reverse gap-2">
                          <AlertDialogCancel>إلغاء</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => deleteUserMutation.mutate(u.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            حذف
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* Add Subscription Dialog */}
      <Dialog open={!!subTarget} onOpenChange={(o) => !o && setSubTarget(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>إضافة اشتراك لـ {subTarget?.email}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <label className="text-sm font-medium mb-1 block">الباقة</label>
              <Select value={subPlanId} onValueChange={(v) => { setSubPlanId(v); const p = (plans as any[])?.find((x: any) => x.id === v); if (p) setSubPaid(String(p.price)); }}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر الباقة" />
                </SelectTrigger>
                <SelectContent>
                  {(plans as any[])?.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} - {p.duration_days} يوم - {p.price} ج.م
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">المبلغ المدفوع</label>
              <Input
                type="number" value={subPaid}
                onChange={(e) => setSubPaid(e.target.value)}
                placeholder="المبلغ"
                dir="ltr"
              />
            </div>
            <Button
              className="w-full"
              onClick={() => {
                if (!subTarget || !subPlanId || !subPaid) { toast.error("اختر الباقة وأدخل المبلغ"); return; }
                addSubMutation.mutate({ userId: subTarget.id, planId: subPlanId, paidAmount: parseFloat(subPaid) });
              }}
              disabled={addSubMutation.isPending}
            >
              {addSubMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : <CreditCard className="h-4 w-4 ml-2" />}
              إضافة الاشتراك
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تعديل بيانات العضو</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <label className="text-sm font-medium mb-1 block">الاسم</label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="الاسم" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">البريد الإلكتروني</label>
              <Input value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="email@example.com" dir="ltr" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">كلمة المرور (اتركها فارغة إن لم ترد التغيير)</label>
              <Input type="password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} placeholder="كلمة المرور الجديدة" dir="ltr" />
            </div>
            <Button className="w-full" onClick={handleEditSave} disabled={updateUserMutation.isPending}>
              {updateUserMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : <Pencil className="h-4 w-4 ml-2" />}
              حفظ التعديلات
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default MembersManager;
