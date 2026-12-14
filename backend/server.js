const express = require('express');
const cors = require('cors');
const oracledb = require('oracledb');

// Chạy ở chế độ thin mode mặc định (không gọi oracledb.initOracleClient)
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

const dbConfig = {
  user: 'QL_SOTHU',
  password: '123456',
  connectString: 'localhost:1521/BTL_PDB',
};

const ALLOWED_CHE_DO_AN = ['Ăn thịt', 'Ăn cỏ', 'Ăn tạp'];
const ALLOWED_GIOI_TINH_DV = ['Đực', 'Cái'];
const ALLOWED_SUC_KHOE = ['Tốt', 'Cần theo dõi', 'Đang điều trị'];
const ALLOWED_GIOI_TINH_NV = ['Nam', 'Nữ'];
const ALLOWED_CONG_VIEC = ['Cho ăn', 'Khám bệnh', 'Vệ sinh chuồng', 'Tiêm phòng'];

function isValidIsoDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function validateKhuNuoi(body, { requireMaKhu = true } = {}) {
  const maKhu = typeof body?.MA_KHU === 'string' ? body.MA_KHU.trim().toUpperCase() : '';
  const tenKhu = typeof body?.TEN_KHU === 'string' ? body.TEN_KHU.trim() : '';
  const viTri = typeof body?.VI_TRI === 'string' ? body.VI_TRI.trim() : '';
  const dienTich = Number(body?.DIEN_TICH);
  const sucChua = Number(body?.SUC_CHUA);

  if (requireMaKhu) {
    if (!maKhu) return { error: 'Mã khu không được để trống.' };
    if (maKhu.length > 10) return { error: 'Mã khu tối đa 10 ký tự.' };
  }
  if (!tenKhu) return { error: 'Tên khu nuôi không được để trống.' };
  if (!viTri) return { error: 'Vị trí không được để trống.' };
  if (!Number.isFinite(dienTich) || dienTich <= 0) {
    return { error: 'Diện tích phải là số dương lớn hơn 0.' };
  }
  if (!Number.isInteger(sucChua) || sucChua <= 0 || sucChua > 99999) {
    return { error: 'Sức chứa phải là số nguyên từ 1 đến 99.999.' };
  }

  return {
    data: {
      MA_KHU: maKhu,
      TEN_KHU: tenKhu,
      VI_TRI: viTri,
      DIEN_TICH: dienTich,
      SUC_CHUA: sucChua,
    },
  };
}

function validateLoaiDongVat(body, { requireMaLoai = true } = {}) {
  const maLoai = typeof body?.MA_LOAI === 'string' ? body.MA_LOAI.trim().toUpperCase() : '';
  const tenLoai = typeof body?.TEN_LOAI === 'string' ? body.TEN_LOAI.trim() : '';
  const moiTruongSong =
    typeof body?.MOI_TRUONG_SONG === 'string' ? body.MOI_TRUONG_SONG.trim() : '';
  const cheDoAn = typeof body?.CHE_DO_AN === 'string' ? body.CHE_DO_AN.trim() : '';

  if (requireMaLoai) {
    if (!maLoai) return { error: 'Mã loài không được để trống.' };
    if (maLoai.length > 10) return { error: 'Mã loài tối đa 10 ký tự.' };
  }
  if (!tenLoai) return { error: 'Tên loài không được để trống.' };
  if (!moiTruongSong) return { error: 'Môi trường sống không được để trống.' };
  if (!ALLOWED_CHE_DO_AN.includes(cheDoAn)) {
    return { error: 'Chế độ ăn chỉ được chọn: Ăn thịt, Ăn cỏ hoặc Ăn tạp.' };
  }

  return {
    data: {
      MA_LOAI: maLoai,
      TEN_LOAI: tenLoai,
      MOI_TRUONG_SONG: moiTruongSong,
      CHE_DO_AN: cheDoAn,
    },
  };
}

function validateDongVat(body, { requireMaDv = true } = {}) {
  const maDv = typeof body?.MA_DV === 'string' ? body.MA_DV.trim().toUpperCase() : '';
  const tenDv = typeof body?.TEN_DV === 'string' ? body.TEN_DV.trim() : '';
  const gioiTinh = typeof body?.GIOI_TINH === 'string' ? body.GIOI_TINH.trim() : '';
  const rawNgaySinh = typeof body?.NGAY_SINH === 'string' ? body.NGAY_SINH.trim() : '';
  const rawCanNang = body?.CAN_NANG;
  const rawSucKhoe = typeof body?.SUC_KHOE === 'string' ? body.SUC_KHOE.trim() : '';
  const maLoai = typeof body?.MA_LOAI === 'string' ? body.MA_LOAI.trim().toUpperCase() : '';
  const maKhu = typeof body?.MA_KHU === 'string' ? body.MA_KHU.trim().toUpperCase() : '';

  if (requireMaDv) {
    if (!maDv) return { error: 'Mã động vật không được để trống.' };
    if (maDv.length > 10) return { error: 'Mã động vật tối đa 10 ký tự.' };
  }
  if (!tenDv) return { error: 'Tên động vật không được để trống.' };
  if (!ALLOWED_GIOI_TINH_DV.includes(gioiTinh)) {
    return { error: 'Giới tính động vật chỉ được chọn: Đực hoặc Cái.' };
  }

  let ngaySinh = null;
  if (rawNgaySinh) {
    if (!isValidIsoDate(rawNgaySinh)) {
      return { error: 'Ngày sinh không hợp lệ (định dạng YYYY-MM-DD).' };
    }
    ngaySinh = rawNgaySinh;
  }

  let canNang = null;
  if (rawCanNang !== null && rawCanNang !== undefined && rawCanNang !== '') {
    const num = Number(rawCanNang);
    if (!Number.isFinite(num) || num <= 0 || num >= 1000000) {
      return { error: 'Cân nặng phải là số dương lớn hơn 0 và nhỏ hơn 1.000.000.' };
    }
    canNang = num;
  }

  let sucKhoe = null;
  if (rawSucKhoe) {
    if (!ALLOWED_SUC_KHOE.includes(rawSucKhoe)) {
      return { error: 'Sức khỏe chỉ được chọn: Tốt, Cần theo dõi hoặc Đang điều trị.' };
    }
    sucKhoe = rawSucKhoe;
  }

  if (!maLoai) return { error: 'Mã loài không được để trống.' };
  if (maLoai.length > 10) return { error: 'Mã loài tối đa 10 ký tự.' };
  if (!maKhu) return { error: 'Mã khu nuôi không được để trống.' };
  if (maKhu.length > 10) return { error: 'Mã khu nuôi tối đa 10 ký tự.' };

  return {
    data: {
      MA_DV: maDv,
      TEN_DV: tenDv,
      GIOI_TINH: gioiTinh,
      NGAY_SINH: ngaySinh,
      CAN_NANG: canNang,
      SUC_KHOE: sucKhoe,
      MA_LOAI: maLoai,
      MA_KHU: maKhu,
    },
  };
}

function handleOracleError(res, err, fallbackMessage, messages = {}) {
  console.error(fallbackMessage, err);

  if (err?.errorNum === 1) {
    return res.status(409).json({
      error: messages.duplicate || 'Dữ liệu bị trùng khóa chính hoặc giá trị duy nhất.',
    });
  }
  if (err?.errorNum === 2291) {
    const parentMsg =
      typeof messages.parentNotFound === 'function'
        ? messages.parentNotFound(err)
        : messages.parentNotFound;
    return res.status(400).json({
      error: parentMsg || 'Khóa ngoại tham chiếu không tồn tại trong bảng cha.',
    });
  }
  if (err?.errorNum === 2292) {
    return res.status(409).json({
      error: messages.foreignKey || 'Không thể xóa bản ghi vì đang được bảng khác tham chiếu.',
    });
  }
  if (err?.errorNum === 2290) {
    return res.status(400).json({
      error: messages.check || 'Dữ liệu không thỏa mãn điều kiện ràng buộc của bảng.',
    });
  }
  if (err?.errorNum === 12899 || err?.errorNum === 1438) {
    return res.status(400).json({ error: 'Giá trị nhập vào vượt quá giới hạn cho phép của bảng.' });
  }

  return res.status(500).json({
    error: fallbackMessage,
    details: err?.message,
  });
}

const KHU_NUOI_ERRORS = {
  duplicate: 'Mã khu nuôi đã tồn tại trong cơ sở dữ liệu.',
  foreignKey: 'Không thể xóa khu nuôi này vì vẫn còn động vật thuộc khu nuôi (bảng DONG_VAT).',
  check: 'Diện tích và sức chứa phải lớn hơn 0.',
};

const LOAI_ERRORS = {
  duplicate: 'Mã loài hoặc tên loài đã tồn tại trong cơ sở dữ liệu.',
  foreignKey: 'Không thể xóa loài động vật này vì vẫn còn động vật thuộc loài này (bảng DONG_VAT).',
  check: 'Chế độ ăn chỉ được chọn: Ăn thịt, Ăn cỏ hoặc Ăn tạp.',
};

const DONG_VAT_ERRORS = {
  duplicate: 'Mã động vật đã tồn tại trong cơ sở dữ liệu.',
  parentNotFound: (err) => {
    const msg = String(err?.message || '');
    if (msg.includes('FK_DV_LOAI')) {
      return 'Mã loài không tồn tại trong bảng LOAI_DONG_VAT.';
    }
    if (msg.includes('FK_DV_KHU')) {
      return 'Mã khu nuôi không tồn tại trong bảng KHU_NUOI.';
    }
    return 'Mã loài hoặc mã khu nuôi không tồn tại.';
  },
  foreignKey: 'Không thể xóa động vật này vì vẫn còn lịch chăm sóc liên quan (bảng LICH_CHAM_SOC).',
  check: 'Giới tính, cân nặng hoặc tình trạng sức khỏe không hợp lệ.',
};

function validateNhanVien(body, { requireMaNv = true } = {}) {
  const maNv = typeof body?.MA_NV === 'string' ? body.MA_NV.trim().toUpperCase() : '';
  const hoTen = typeof body?.HO_TEN === 'string' ? body.HO_TEN.trim() : '';
  const gioiTinh = typeof body?.GIOI_TINH === 'string' ? body.GIOI_TINH.trim() : '';
  const ngaySinh = typeof body?.NGAY_SINH === 'string' ? body.NGAY_SINH.trim() : '';
  const sdt = typeof body?.SDT === 'string' ? body.SDT.trim() : '';
  const chucVu = typeof body?.CHUC_VU === 'string' ? body.CHUC_VU.trim() : '';
  const luong = Number(body?.LUONG);

  if (requireMaNv) {
    if (!maNv) return { error: 'Mã nhân viên không được để trống.' };
    if (maNv.length > 10) return { error: 'Mã nhân viên tối đa 10 ký tự.' };
  }
  if (!hoTen) return { error: 'Họ tên không được để trống.' };
  if (!ALLOWED_GIOI_TINH_NV.includes(gioiTinh)) {
    return { error: 'Giới tính nhân viên chỉ được chọn: Nam hoặc Nữ.' };
  }
  if (!ngaySinh || !isValidIsoDate(ngaySinh)) {
    return { error: 'Ngày sinh không hợp lệ (định dạng YYYY-MM-DD).' };
  }
  if (!sdt) return { error: 'Số điện thoại không được để trống.' };
  if (sdt.length > 15) return { error: 'Số điện thoại tối đa 15 ký tự.' };
  if (!chucVu) return { error: 'Chức vụ không được để trống.' };
  if (!Number.isInteger(luong) || luong <= 0 || luong > 999999999999) {
    return { error: 'Lương phải là số nguyên dương lớn hơn 0.' };
  }

  return {
    data: {
      MA_NV: maNv,
      HO_TEN: hoTen,
      GIOI_TINH: gioiTinh,
      NGAY_SINH: ngaySinh,
      SDT: sdt,
      CHUC_VU: chucVu,
      LUONG: luong,
    },
  };
}

function validateLichChamSoc(body, { requireMaLich = true } = {}) {
  const maLich = typeof body?.MA_LICH === 'string' ? body.MA_LICH.trim().toUpperCase() : '';
  const maDv = typeof body?.MA_DV === 'string' ? body.MA_DV.trim().toUpperCase() : '';
  const maNv = typeof body?.MA_NV === 'string' ? body.MA_NV.trim().toUpperCase() : '';
  const ngayChamSoc = typeof body?.NGAY_CHAM_SOC === 'string' ? body.NGAY_CHAM_SOC.trim() : '';
  const congViec = typeof body?.CONG_VIEC === 'string' ? body.CONG_VIEC.trim() : '';
  const rawChiPhi = body?.CHI_PHI;
  const rawGhiChu = typeof body?.GHI_CHU === 'string' ? body.GHI_CHU.trim() : '';

  if (requireMaLich) {
    if (!maLich) return { error: 'Mã lịch chăm sóc không được để trống.' };
    if (maLich.length > 10) return { error: 'Mã lịch chăm sóc tối đa 10 ký tự.' };
  }
  if (!maDv) return { error: 'Mã động vật không được để trống.' };
  if (maDv.length > 10) return { error: 'Mã động vật tối đa 10 ký tự.' };
  if (!maNv) return { error: 'Mã nhân viên không được để trống.' };
  if (maNv.length > 10) return { error: 'Mã nhân viên tối đa 10 ký tự.' };
  if (!ngayChamSoc || !isValidIsoDate(ngayChamSoc)) {
    return { error: 'Ngày chăm sóc không hợp lệ (định dạng YYYY-MM-DD).' };
  }
  if (!ALLOWED_CONG_VIEC.includes(congViec)) {
    return { error: 'Công việc chỉ được chọn: Cho ăn, Khám bệnh, Vệ sinh chuồng hoặc Tiêm phòng.' };
  }

  let chiPhi = null;
  if (rawChiPhi !== null && rawChiPhi !== undefined && rawChiPhi !== '') {
    const num = Number(rawChiPhi);
    if (!Number.isInteger(num) || num < 0 || num > 999999999999) {
      return { error: 'Chi phí phải là số nguyên lớn hơn hoặc bằng 0.' };
    }
    chiPhi = num;
  }

  return {
    data: {
      MA_LICH: maLich,
      MA_DV: maDv,
      MA_NV: maNv,
      NGAY_CHAM_SOC: ngayChamSoc,
      CONG_VIEC: congViec,
      CHI_PHI: chiPhi,
      GHI_CHU: rawGhiChu || null,
    },
  };
}

const NHAN_VIEN_ERRORS = {
  duplicate: 'Mã nhân viên hoặc số điện thoại đã tồn tại trong cơ sở dữ liệu.',
  foreignKey: 'Không thể xóa nhân viên này vì vẫn còn lịch chăm sóc liên quan (bảng LICH_CHAM_SOC).',
  check: 'Giới tính (Nam/Nữ) hoặc lương (> 0) không hợp lệ.',
};

const LICH_CHAM_SOC_ERRORS = {
  duplicate: 'Mã lịch chăm sóc đã tồn tại trong cơ sở dữ liệu.',
  parentNotFound: (err) => {
    const msg = String(err?.message || '');
    if (msg.includes('FK_LCS_DV')) {
      return 'Mã động vật không tồn tại trong bảng DONG_VAT.';
    }
    if (msg.includes('FK_LCS_NV')) {
      return 'Mã nhân viên không tồn tại trong bảng NHAN_VIEN.';
    }
    return 'Mã động vật hoặc mã nhân viên không tồn tại.';
  },
  check: 'Công việc hoặc chi phí (>= 0) không hợp lệ.',
};

async function withConnection(handler) {
  let connection;
  try {
    connection = await oracledb.getConnection(dbConfig);
    return await handler(connection);
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Lỗi khi đóng kết nối Oracle:', closeErr);
      }
    }
  }
}

// ===================== KHU_NUOI =====================
app.get('/api/khu-nuoi', async (req, res) => {
  try {
    const rows = await withConnection(async (conn) => {
      const result = await conn.execute(
        'SELECT MA_KHU, TEN_KHU, VI_TRI, DIEN_TICH, SUC_CHUA FROM KHU_NUOI ORDER BY MA_KHU'
      );
      return result.rows;
    });
    res.json(rows);
  } catch (err) {
    handleOracleError(res, err, 'Không thể lấy dữ liệu từ bảng KHU_NUOI.', KHU_NUOI_ERRORS);
  }
});

app.post('/api/khu-nuoi', async (req, res) => {
  const { error, data } = validateKhuNuoi(req.body, { requireMaKhu: true });
  if (error) return res.status(400).json({ error });

  try {
    await withConnection(async (conn) => {
      await conn.execute(
        `INSERT INTO KHU_NUOI (MA_KHU, TEN_KHU, VI_TRI, DIEN_TICH, SUC_CHUA)
         VALUES (:ma_khu, :ten_khu, :vi_tri, :dien_tich, :suc_chua)`,
        {
          ma_khu: data.MA_KHU,
          ten_khu: data.TEN_KHU,
          vi_tri: data.VI_TRI,
          dien_tich: data.DIEN_TICH,
          suc_chua: data.SUC_CHUA,
        },
        { autoCommit: true }
      );
    });
    res.status(201).json(data);
  } catch (err) {
    handleOracleError(res, err, 'Không thể thêm khu nuôi mới.', KHU_NUOI_ERRORS);
  }
});

app.put('/api/khu-nuoi/:maKhu', async (req, res) => {
  const maKhu = req.params.maKhu.trim();
  if (!maKhu) return res.status(400).json({ error: 'Thiếu mã khu cần cập nhật.' });

  const { error, data } = validateKhuNuoi(req.body, { requireMaKhu: false });
  if (error) return res.status(400).json({ error });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        `UPDATE KHU_NUOI
         SET TEN_KHU = :ten_khu,
             VI_TRI = :vi_tri,
             DIEN_TICH = :dien_tich,
             SUC_CHUA = :suc_chua
         WHERE MA_KHU = :ma_khu`,
        {
          ma_khu: maKhu,
          ten_khu: data.TEN_KHU,
          vi_tri: data.VI_TRI,
          dien_tich: data.DIEN_TICH,
          suc_chua: data.SUC_CHUA,
        },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy khu nuôi "${maKhu}".` });
    }

    res.json({ ...data, MA_KHU: maKhu });
  } catch (err) {
    handleOracleError(res, err, 'Không thể cập nhật khu nuôi.', KHU_NUOI_ERRORS);
  }
});

app.delete('/api/khu-nuoi/:maKhu', async (req, res) => {
  const maKhu = req.params.maKhu.trim();
  if (!maKhu) return res.status(400).json({ error: 'Thiếu mã khu cần xóa.' });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        'DELETE FROM KHU_NUOI WHERE MA_KHU = :ma_khu',
        { ma_khu: maKhu },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy khu nuôi "${maKhu}".` });
    }

    res.json({ message: 'Đã xóa khu nuôi thành công.', MA_KHU: maKhu });
  } catch (err) {
    handleOracleError(res, err, 'Không thể xóa khu nuôi.', KHU_NUOI_ERRORS);
  }
});

// ===================== LOAI_DONG_VAT =====================
app.get('/api/loai-dong-vat', async (req, res) => {
  try {
    const rows = await withConnection(async (conn) => {
      const result = await conn.execute(
        'SELECT MA_LOAI, TEN_LOAI, MOI_TRUONG_SONG, CHE_DO_AN FROM LOAI_DONG_VAT ORDER BY MA_LOAI'
      );
      return result.rows;
    });
    res.json(rows);
  } catch (err) {
    handleOracleError(res, err, 'Không thể lấy dữ liệu từ bảng LOAI_DONG_VAT.', LOAI_ERRORS);
  }
});

app.post('/api/loai-dong-vat', async (req, res) => {
  const { error, data } = validateLoaiDongVat(req.body, { requireMaLoai: true });
  if (error) return res.status(400).json({ error });

  try {
    await withConnection(async (conn) => {
      await conn.execute(
        `INSERT INTO LOAI_DONG_VAT (MA_LOAI, TEN_LOAI, MOI_TRUONG_SONG, CHE_DO_AN)
         VALUES (:ma_loai, :ten_loai, :moi_truong_song, :che_do_an)`,
        {
          ma_loai: data.MA_LOAI,
          ten_loai: data.TEN_LOAI,
          moi_truong_song: data.MOI_TRUONG_SONG,
          che_do_an: data.CHE_DO_AN,
        },
        { autoCommit: true }
      );
    });
    res.status(201).json(data);
  } catch (err) {
    handleOracleError(res, err, 'Không thể thêm loài động vật mới.', LOAI_ERRORS);
  }
});

app.put('/api/loai-dong-vat/:maLoai', async (req, res) => {
  const maLoai = req.params.maLoai.trim();
  if (!maLoai) return res.status(400).json({ error: 'Thiếu mã loài cần cập nhật.' });

  const { error, data } = validateLoaiDongVat(req.body, { requireMaLoai: false });
  if (error) return res.status(400).json({ error });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        `UPDATE LOAI_DONG_VAT
         SET TEN_LOAI = :ten_loai,
             MOI_TRUONG_SONG = :moi_truong_song,
             CHE_DO_AN = :che_do_an
         WHERE MA_LOAI = :ma_loai`,
        {
          ma_loai: maLoai,
          ten_loai: data.TEN_LOAI,
          moi_truong_song: data.MOI_TRUONG_SONG,
          che_do_an: data.CHE_DO_AN,
        },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy loài động vật "${maLoai}".` });
    }

    res.json({ ...data, MA_LOAI: maLoai });
  } catch (err) {
    handleOracleError(res, err, 'Không thể cập nhật loài động vật.', LOAI_ERRORS);
  }
});

app.delete('/api/loai-dong-vat/:maLoai', async (req, res) => {
  const maLoai = req.params.maLoai.trim();
  if (!maLoai) return res.status(400).json({ error: 'Thiếu mã loài cần xóa.' });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        'DELETE FROM LOAI_DONG_VAT WHERE MA_LOAI = :ma_loai',
        { ma_loai: maLoai },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy loài động vật "${maLoai}".` });
    }

    res.json({ message: 'Đã xóa loài động vật thành công.', MA_LOAI: maLoai });
  } catch (err) {
    handleOracleError(res, err, 'Không thể xóa loài động vật.', LOAI_ERRORS);
  }
});

// ===================== DONG_VAT =====================
app.get('/api/dong-vat', async (req, res) => {
  try {
    const rows = await withConnection(async (conn) => {
      const result = await conn.execute(
        `SELECT MA_DV,
                TEN_DV,
                GIOI_TINH,
                TO_CHAR(NGAY_SINH, 'YYYY-MM-DD') AS NGAY_SINH,
                CAN_NANG,
                SUC_KHOE,
                MA_LOAI,
                MA_KHU
         FROM DONG_VAT
         ORDER BY MA_DV`
      );
      return result.rows;
    });
    res.json(rows);
  } catch (err) {
    handleOracleError(res, err, 'Không thể lấy dữ liệu từ bảng DONG_VAT.', DONG_VAT_ERRORS);
  }
});

app.post('/api/dong-vat', async (req, res) => {
  const { error, data } = validateDongVat(req.body, { requireMaDv: true });
  if (error) return res.status(400).json({ error });

  try {
    await withConnection(async (conn) => {
      await conn.execute(
        `INSERT INTO DONG_VAT (MA_DV, TEN_DV, GIOI_TINH, NGAY_SINH, CAN_NANG, SUC_KHOE, MA_LOAI, MA_KHU)
         VALUES (:ma_dv, :ten_dv, :gioi_tinh, TO_DATE(:ngay_sinh, 'YYYY-MM-DD'), :can_nang, :suc_khoe, :ma_loai, :ma_khu)`,
        {
          ma_dv: data.MA_DV,
          ten_dv: data.TEN_DV,
          gioi_tinh: data.GIOI_TINH,
          ngay_sinh: data.NGAY_SINH,
          can_nang: data.CAN_NANG,
          suc_khoe: data.SUC_KHOE,
          ma_loai: data.MA_LOAI,
          ma_khu: data.MA_KHU,
        },
        { autoCommit: true }
      );
    });
    res.status(201).json(data);
  } catch (err) {
    handleOracleError(res, err, 'Không thể thêm động vật mới.', DONG_VAT_ERRORS);
  }
});

app.put('/api/dong-vat/:maDv', async (req, res) => {
  const maDv = req.params.maDv.trim();
  if (!maDv) return res.status(400).json({ error: 'Thiếu mã động vật cần cập nhật.' });

  const { error, data } = validateDongVat(req.body, { requireMaDv: false });
  if (error) return res.status(400).json({ error });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        `UPDATE DONG_VAT
         SET TEN_DV = :ten_dv,
             GIOI_TINH = :gioi_tinh,
             NGAY_SINH = TO_DATE(:ngay_sinh, 'YYYY-MM-DD'),
             CAN_NANG = :can_nang,
             SUC_KHOE = :suc_khoe,
             MA_LOAI = :ma_loai,
             MA_KHU = :ma_khu
         WHERE MA_DV = :ma_dv`,
        {
          ma_dv: maDv,
          ten_dv: data.TEN_DV,
          gioi_tinh: data.GIOI_TINH,
          ngay_sinh: data.NGAY_SINH,
          can_nang: data.CAN_NANG,
          suc_khoe: data.SUC_KHOE,
          ma_loai: data.MA_LOAI,
          ma_khu: data.MA_KHU,
        },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy động vật "${maDv}".` });
    }

    res.json({ ...data, MA_DV: maDv });
  } catch (err) {
    handleOracleError(res, err, 'Không thể cập nhật động vật.', DONG_VAT_ERRORS);
  }
});

app.delete('/api/dong-vat/:maDv', async (req, res) => {
  const maDv = req.params.maDv.trim();
  if (!maDv) return res.status(400).json({ error: 'Thiếu mã động vật cần xóa.' });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        'DELETE FROM DONG_VAT WHERE MA_DV = :ma_dv',
        { ma_dv: maDv },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy động vật "${maDv}".` });
    }

    res.json({ message: 'Đã xóa động vật thành công.', MA_DV: maDv });
  } catch (err) {
    handleOracleError(res, err, 'Không thể xóa động vật.', DONG_VAT_ERRORS);
  }
});

// ===================== NHAN_VIEN =====================
app.get('/api/nhan-vien', async (req, res) => {
  try {
    const rows = await withConnection(async (conn) => {
      const result = await conn.execute(
        `SELECT MA_NV,
                HO_TEN,
                GIOI_TINH,
                TO_CHAR(NGAY_SINH, 'YYYY-MM-DD') AS NGAY_SINH,
                SDT,
                CHUC_VU,
                LUONG
         FROM NHAN_VIEN
         ORDER BY MA_NV`
      );
      return result.rows;
    });
    res.json(rows);
  } catch (err) {
    handleOracleError(res, err, 'Không thể lấy dữ liệu từ bảng NHAN_VIEN.', NHAN_VIEN_ERRORS);
  }
});

app.post('/api/nhan-vien', async (req, res) => {
  const { error, data } = validateNhanVien(req.body, { requireMaNv: true });
  if (error) return res.status(400).json({ error });

  try {
    await withConnection(async (conn) => {
      await conn.execute(
        `INSERT INTO NHAN_VIEN (MA_NV, HO_TEN, GIOI_TINH, NGAY_SINH, SDT, CHUC_VU, LUONG)
         VALUES (:ma_nv, :ho_ten, :gioi_tinh, TO_DATE(:ngay_sinh, 'YYYY-MM-DD'), :sdt, :chuc_vu, :luong)`,
        {
          ma_nv: data.MA_NV,
          ho_ten: data.HO_TEN,
          gioi_tinh: data.GIOI_TINH,
          ngay_sinh: data.NGAY_SINH,
          sdt: data.SDT,
          chuc_vu: data.CHUC_VU,
          luong: data.LUONG,
        },
        { autoCommit: true }
      );
    });
    res.status(201).json(data);
  } catch (err) {
    handleOracleError(res, err, 'Không thể thêm nhân viên mới.', NHAN_VIEN_ERRORS);
  }
});

app.put('/api/nhan-vien/:maNv', async (req, res) => {
  const maNv = req.params.maNv.trim();
  if (!maNv) return res.status(400).json({ error: 'Thiếu mã nhân viên cần cập nhật.' });

  const { error, data } = validateNhanVien(req.body, { requireMaNv: false });
  if (error) return res.status(400).json({ error });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        `UPDATE NHAN_VIEN
         SET HO_TEN = :ho_ten,
             GIOI_TINH = :gioi_tinh,
             NGAY_SINH = TO_DATE(:ngay_sinh, 'YYYY-MM-DD'),
             SDT = :sdt,
             CHUC_VU = :chuc_vu,
             LUONG = :luong
         WHERE MA_NV = :ma_nv`,
        {
          ma_nv: maNv,
          ho_ten: data.HO_TEN,
          gioi_tinh: data.GIOI_TINH,
          ngay_sinh: data.NGAY_SINH,
          sdt: data.SDT,
          chuc_vu: data.CHUC_VU,
          luong: data.LUONG,
        },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy nhân viên "${maNv}".` });
    }

    res.json({ ...data, MA_NV: maNv });
  } catch (err) {
    handleOracleError(res, err, 'Không thể cập nhật nhân viên.', NHAN_VIEN_ERRORS);
  }
});

app.delete('/api/nhan-vien/:maNv', async (req, res) => {
  const maNv = req.params.maNv.trim();
  if (!maNv) return res.status(400).json({ error: 'Thiếu mã nhân viên cần xóa.' });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        'DELETE FROM NHAN_VIEN WHERE MA_NV = :ma_nv',
        { ma_nv: maNv },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy nhân viên "${maNv}".` });
    }

    res.json({ message: 'Đã xóa nhân viên thành công.', MA_NV: maNv });
  } catch (err) {
    handleOracleError(res, err, 'Không thể xóa nhân viên.', NHAN_VIEN_ERRORS);
  }
});

// ===================== LICH_CHAM_SOC =====================
app.get('/api/lich-cham-soc', async (req, res) => {
  try {
    const rows = await withConnection(async (conn) => {
      const result = await conn.execute(
        `SELECT MA_LICH,
                MA_DV,
                MA_NV,
                TO_CHAR(NGAY_CHAM_SOC, 'YYYY-MM-DD') AS NGAY_CHAM_SOC,
                CONG_VIEC,
                CHI_PHI,
                GHI_CHU
         FROM LICH_CHAM_SOC
         ORDER BY MA_LICH`
      );
      return result.rows;
    });
    res.json(rows);
  } catch (err) {
    handleOracleError(
      res,
      err,
      'Không thể lấy dữ liệu từ bảng LICH_CHAM_SOC.',
      LICH_CHAM_SOC_ERRORS
    );
  }
});

app.post('/api/lich-cham-soc', async (req, res) => {
  const { error, data } = validateLichChamSoc(req.body, { requireMaLich: true });
  if (error) return res.status(400).json({ error });

  try {
    await withConnection(async (conn) => {
      await conn.execute(
        `INSERT INTO LICH_CHAM_SOC (MA_LICH, MA_DV, MA_NV, NGAY_CHAM_SOC, CONG_VIEC, CHI_PHI, GHI_CHU)
         VALUES (:ma_lich, :ma_dv, :ma_nv, TO_DATE(:ngay_cham_soc, 'YYYY-MM-DD'), :cong_viec, :chi_phi, :ghi_chu)`,
        {
          ma_lich: data.MA_LICH,
          ma_dv: data.MA_DV,
          ma_nv: data.MA_NV,
          ngay_cham_soc: data.NGAY_CHAM_SOC,
          cong_viec: data.CONG_VIEC,
          chi_phi: data.CHI_PHI,
          ghi_chu: data.GHI_CHU,
        },
        { autoCommit: true }
      );
    });
    res.status(201).json(data);
  } catch (err) {
    handleOracleError(res, err, 'Không thể thêm lịch chăm sóc mới.', LICH_CHAM_SOC_ERRORS);
  }
});

app.put('/api/lich-cham-soc/:maLich', async (req, res) => {
  const maLich = req.params.maLich.trim();
  if (!maLich) return res.status(400).json({ error: 'Thiếu mã lịch chăm sóc cần cập nhật.' });

  const { error, data } = validateLichChamSoc(req.body, { requireMaLich: false });
  if (error) return res.status(400).json({ error });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        `UPDATE LICH_CHAM_SOC
         SET MA_DV = :ma_dv,
             MA_NV = :ma_nv,
             NGAY_CHAM_SOC = TO_DATE(:ngay_cham_soc, 'YYYY-MM-DD'),
             CONG_VIEC = :cong_viec,
             CHI_PHI = :chi_phi,
             GHI_CHU = :ghi_chu
         WHERE MA_LICH = :ma_lich`,
        {
          ma_lich: maLich,
          ma_dv: data.MA_DV,
          ma_nv: data.MA_NV,
          ngay_cham_soc: data.NGAY_CHAM_SOC,
          cong_viec: data.CONG_VIEC,
          chi_phi: data.CHI_PHI,
          ghi_chu: data.GHI_CHU,
        },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy lịch chăm sóc "${maLich}".` });
    }

    res.json({ ...data, MA_LICH: maLich });
  } catch (err) {
    handleOracleError(res, err, 'Không thể cập nhật lịch chăm sóc.', LICH_CHAM_SOC_ERRORS);
  }
});

app.delete('/api/lich-cham-soc/:maLich', async (req, res) => {
  const maLich = req.params.maLich.trim();
  if (!maLich) return res.status(400).json({ error: 'Thiếu mã lịch chăm sóc cần xóa.' });

  try {
    const rowsAffected = await withConnection(async (conn) => {
      const result = await conn.execute(
        'DELETE FROM LICH_CHAM_SOC WHERE MA_LICH = :ma_lich',
        { ma_lich: maLich },
        { autoCommit: true }
      );
      return result.rowsAffected;
    });

    if (!rowsAffected) {
      return res.status(404).json({ error: `Không tìm thấy lịch chăm sóc "${maLich}".` });
    }

    res.json({ message: 'Đã xóa lịch chăm sóc thành công.', MA_LICH: maLich });
  } catch (err) {
    handleOracleError(res, err, 'Không thể xóa lịch chăm sóc.', LICH_CHAM_SOC_ERRORS);
  }
});

// ===================== THONG_KE =====================
app.get('/api/thong-ke', async (req, res) => {
  try {
    const stats = await withConnection(async (conn) => {
      const tongQuanRes = await conn.execute(`
        SELECT
          (SELECT COUNT(*) FROM KHU_NUOI) AS TONG_KHU_NUOI,
          (SELECT COUNT(*) FROM LOAI_DONG_VAT) AS TONG_LOAI,
          (SELECT COUNT(*) FROM DONG_VAT) AS TONG_DONG_VAT,
          (SELECT COUNT(*) FROM NHAN_VIEN) AS TONG_NHAN_VIEN,
          (SELECT COUNT(*) FROM LICH_CHAM_SOC) AS TONG_LICH_CHAM_SOC,
          (SELECT NVL(SUM(DIEN_TICH), 0) FROM KHU_NUOI) AS TONG_DIEN_TICH,
          (SELECT NVL(SUM(SUC_CHUA), 0) FROM KHU_NUOI) AS TONG_SUC_CHUA,
          (SELECT NVL(SUM(LUONG), 0) FROM NHAN_VIEN) AS TONG_QUY_LUONG,
          (SELECT NVL(SUM(CHI_PHI), 0) FROM LICH_CHAM_SOC) AS TONG_CHI_PHI_CHAM_SOC
        FROM DUAL
      `);

      const khuNuoiRes = await conn.execute(`
        SELECT kn.MA_KHU,
               kn.TEN_KHU,
               NVL(kn.SUC_CHUA, 0) AS SUC_CHUA,
               COUNT(dv.MA_DV) AS SO_DONG_VAT,
               CASE
                 WHEN NVL(kn.SUC_CHUA, 0) > 0 THEN ROUND(COUNT(dv.MA_DV) * 100 / kn.SUC_CHUA, 1)
                 ELSE 0
               END AS TY_LE_LAP_DAY
        FROM KHU_NUOI kn
        LEFT JOIN DONG_VAT dv ON dv.MA_KHU = kn.MA_KHU
        GROUP BY kn.MA_KHU, kn.TEN_KHU, kn.SUC_CHUA
        ORDER BY SO_DONG_VAT DESC, kn.MA_KHU ASC
      `);

      const sucKhoeRes = await conn.execute(`
        SELECT NVL(SUC_KHOE, 'Chưa cập nhật') AS SUC_KHOE,
               COUNT(*) AS SO_LUONG
        FROM DONG_VAT
        GROUP BY NVL(SUC_KHOE, 'Chưa cập nhật')
        ORDER BY SO_LUONG DESC, SUC_KHOE ASC
      `);

      const cheDoAnRes = await conn.execute(`
        SELECT l.CHE_DO_AN,
               COUNT(DISTINCT l.MA_LOAI) AS SO_LOAI,
               COUNT(dv.MA_DV) AS SO_DONG_VAT
        FROM LOAI_DONG_VAT l
        LEFT JOIN DONG_VAT dv ON dv.MA_LOAI = l.MA_LOAI
        GROUP BY l.CHE_DO_AN
        ORDER BY SO_DONG_VAT DESC, l.CHE_DO_AN ASC
      `);

      const congViecRes = await conn.execute(`
        SELECT CONG_VIEC,
               COUNT(*) AS SO_LUOT,
               NVL(SUM(CHI_PHI), 0) AS TONG_CHI_PHI
        FROM LICH_CHAM_SOC
        GROUP BY CONG_VIEC
        ORDER BY TONG_CHI_PHI DESC, SO_LUOT DESC
      `);

      const chucVuRes = await conn.execute(`
        SELECT CHUC_VU,
               COUNT(*) AS SO_NHAN_VIEN,
               NVL(SUM(LUONG), 0) AS TONG_LUONG,
               ROUND(AVG(LUONG), 0) AS LUONG_TRUNG_BINH
        FROM NHAN_VIEN
        GROUP BY CHUC_VU
        ORDER BY TONG_LUONG DESC, CHUC_VU ASC
      `);

      return {
        tongQuan: tongQuanRes.rows[0] || {},
        theoKhuNuoi: khuNuoiRes.rows,
        theoSucKhoe: sucKhoeRes.rows,
        theoCheDoAn: cheDoAnRes.rows,
        theoCongViec: congViecRes.rows,
        theoChucVu: chucVuRes.rows,
      };
    });

    res.json(stats);
  } catch (err) {
    handleOracleError(res, err, 'Không thể tải dữ liệu thống kê từ Oracle.');
  }
});

app.listen(PORT, () => {
  console.log(`Server đang chạy tại http://localhost:${PORT}`);
});
