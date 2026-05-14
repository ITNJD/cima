import { useState } from "react";
import { useSubscriptionPlans, SubscriptionPlan } from "@/hooks/useSubscriptionPlans";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, Check, X, Save, Loader2 } from "lucide-react";

const SubscriptionPlansManager = () => {
  const { plans, isLoading, addPlan, updatePlan, deletePlan } = useSubscriptionPlans();

  const [newName, setNewName] = useState("");
  const [newDuration, setNewDuration] = useState("");
  const [newPrice, setNewPrice] = useState("");

  const [editPlan, setEditPlan] = useState<SubscriptionPlan | null>(null);
  const [editName, setEditName] = useState("");
  const [editDuration, setEditDuration] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editActive, setEditActive] = useState(true);

  const handleAdd = () => {
    if (!newName || !newDuration || !newPrice) {
      toast.error("جميع الحقول مطلوبة");
      return;
    }
    addPlan.mutate(
      { name: newName, duration_days: parseInt(newDuration), price: parseFloat(newPrice) },
      {
        onSuccess: () => {
          setNewName("");
          setNewDuration("");
          setNewPrice("");
        },
      }
    );
  };

  const openEdit = (plan: SubscriptionPlan) => {
    setEditPlan(plan);
    setEditName(plan.name);
    setEditDuration(String(plan.duration_days));
    setEditPrice(String(plan.price));
    setEditActive(plan.is_active);
  };

  const handleEdit = () => {
    if (!editPlan || !editName || !editDuration || !editPrice) {
      toast.error("جميع الحقول مطلوبة");
      return;
    }
    updatePlan.mutate({
      id: editPlan.id,
      name: editName,
      duration_days: parseInt(editDuration),
      price: parseFloat(editPrice),
      is_active: editActive,
    });
    setEditPlan(null);
  };

  const toggleActive = (plan: SubscriptionPlan) => {
    updatePlan.mutate({ id: plan.id, is_active: !plan.is_active });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>إدارة باقات الاشتراك</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input
            placeholder="اسم الباقة"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">المدة بالأيام</label>
            <Input
              type="number"
              placeholder="مثل 30"
              value={newDuration}
              onChange={(e) => setNewDuration(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">السعر</label>
            <Input
              type="number"
              placeholder="مثل 99.99"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button onClick={handleAdd} className="w-full gap-2" disabled={addPlan.isPending}>
              {addPlan.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              إضافة
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : plans.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">لا توجد باقات</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الاسم</TableHead>
                <TableHead className="text-right">المدة</TableHead>
                <TableHead className="text-right">السعر</TableHead>
                <TableHead className="text-right">الحالة</TableHead>
                <TableHead className="text-right">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((plan) => (
                <TableRow key={plan.id}>
                  <TableCell className="font-medium">{plan.name}</TableCell>
                  <TableCell>{plan.duration_days} يوم</TableCell>
                  <TableCell>{plan.price} ج.م</TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleActive(plan)}
                      className={plan.is_active ? "text-green-500" : "text-red-500"}
                    >
                      {plan.is_active ? <><Check className="h-3 w-3 ml-1" />مفعل</> : <><X className="h-3 w-3 ml-1" />غير مفعل</>}
                    </Button>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(plan)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent dir="rtl">
                          <AlertDialogHeader>
                            <AlertDialogTitle>حذف الباقة</AlertDialogTitle>
                            <AlertDialogDescription>
                              هل أنت متأكد من حذف "{plan.name}"؟ لا يمكن التراجع عن هذا الإجراء.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter className="flex-row-reverse gap-2">
                            <AlertDialogCancel>إلغاء</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deletePlan.mutate(plan.id)}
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

      <Dialog open={!!editPlan} onOpenChange={(open) => !open && setEditPlan(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تعديل الباقة</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <label className="text-sm font-medium mb-1 block">اسم الباقة</label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">المدة بالأيام</label>
              <Input type="number" value={editDuration} onChange={(e) => setEditDuration(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">السعر</label>
              <Input type="number" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} />
            </div>
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium">مفعلة</label>
              <Button
                variant={editActive ? "default" : "secondary"}
                size="sm"
                onClick={() => setEditActive(!editActive)}
              >
                {editActive ? "نعم" : "لا"}
              </Button>
            </div>
            <Button onClick={handleEdit} className="w-full" disabled={updatePlan.isPending}>
              {updatePlan.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin ml-2" />
              ) : (
                <Save className="h-4 w-4 ml-2" />
              )}
              حفظ التغييرات
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default SubscriptionPlansManager;
