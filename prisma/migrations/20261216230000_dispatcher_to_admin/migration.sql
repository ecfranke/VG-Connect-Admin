-- 管理公司员工 (DISPATCHER) becomes 管理员 (ADMIN): staff + create agencies + add staff
ALTER TYPE "Role" RENAME VALUE 'DISPATCHER' TO 'ADMIN';
