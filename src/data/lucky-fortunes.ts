export interface LuckyFortune {
  id: string;
  title: string;
  verse: string;
  source: string;
  meaningTrend: string;
  meaningClassic: string;
  luckyAction: string;
  isGrandFortune?: boolean;
}

export const REGULAR_FORTUNES: readonly LuckyFortune[] = [
  {
    id: "kieu-01",
    title: "Xuân Mở Lối Hoa",
    verse: "Cỏ non xanh tận chân trời,\nCành lê trắng điểm một vài bông hoa.",
    source: "Truyện Kiều — Nguyễn Du",
    meaningTrend:
      "Năm Đinh Mùi 2027 mở bát mượt như nhung, dự án nào chạm tay cũng xanh mượt KPI, mood luôn peak thật sự.",
    meaningClassic:
      "Năm mới mở ra khởi đầu tươi sáng, tâm thế thảnh thơi, công việc và cuộc sống đều nảy nở thuận hòa.",
    luckyAction: "Đi dạo sáng Mùng 1 và gửi lời chúc cho 3 người thân thương.",
  },
  {
    id: "kieu-02",
    title: "Hội Gặp Quý Nhân",
    verse: "Người đâu gặp gỡ làm chi,\nTrăm năm biết có duyên gì hay không.",
    source: "Truyện Kiều — Nguyễn Du",
    meaningTrend:
      "Tín hiệu vũ trụ cực mạnh: 2027 dễ đụng trúng đồng đội hợp gu hoặc crush cực đỉnh, khỏi cần hỏi AI tư vấn nữa!",
    meaningClassic:
      "Năm mới hữu duyên gặp được bạn hiền và quý nhân nâng đỡ, thêm nhiều mối quan hệ tốt đẹp bền lâu.",
    luckyAction: "Chủ động nhắn tin hỏi thăm một người bạn lâu ngày chưa gặp.",
  },
  {
    id: "kieu-03",
    title: "Đèn Sáng Đường Xa",
    verse: "Thiện căn ở tại lòng ta,\nChữ tâm kia mới bằng ba chữ tài.",
    source: "Truyện Kiều — Nguyễn Du",
    meaningTrend:
      "Cứ sống tử tế, làm việc có tâm thì 2027 cơ địa khó thất nghiệp, cơ hội ngon tự tìm đến gõ cửa.",
    meaningClassic:
      "Giữ lòng ngay thẳng và ấm áp, phúc lộc sẽ tự khắc tìm về, mọi việc lớn nhỏ đều êm xuôi trọn vẹn.",
    luckyAction: "Làm một việc tử tế nhỏ không cần báo đáp trong tuần đầu năm.",
  },
  {
    id: "kieu-04",
    title: "Gió Thuận Buồm Xuôi",
    verse: "Rừng phong thu đã nhuộm màu quan san,\nDặm hồng bụi cuốn chinh an.",
    source: "Truyện Kiều — Nguyễn Du",
    meaningTrend:
      "Tinh thần Dế Mèn phiêu lưu ký trỗi dậy! 2027 có ít nhất 2 chuyến đi xịn sò đổi gió, ảnh Locket chụp cháy máy.",
    meaningClassic:
      "Một năm rộng mở cho những chuyến đi xa, mở mang tầm mắt và đón nhận nhiều trải nghiệm đáng nhớ.",
    luckyAction: "Ghim ngay một điểm đến trong mơ vào ghi chú năm 2027.",
  },
  {
    id: "cadao-05",
    title: "Tích Tiểu Thành Đại",
    verse: "Kiến tha lâu cũng đầy tổ,\nNăng nhặt chặt bị, năm sau rủng rỉnh.",
    source: "Tục ngữ Việt Nam",
    meaningTrend:
      "Đang tích lũy tài sản cực chuẩn bài! Kiên trì thêm chút nữa là cuối năm 2027 nhìn số dư mỉm cười bá khí ngút trời.",
    meaningClassic:
      "Sự chăm chỉ và tiết kiệm từng chút một sẽ mang lại thành quả vững chắc, tài chính dư dả cuối năm.",
    luckyAction: "Bỏ ống heo hoặc mở một khoản tiết kiệm lấy may đầu xuân.",
  },
  {
    id: "cadao-06",
    title: "Nắng Ấm Quanh Nhà",
    verse: "Thuận vợ thuận chồng tát biển Đông cũng cạn,\nTrong ấm ngoài êm, vạn sự an lành.",
    source: "Ca dao Việt Nam",
    meaningTrend:
      "Gia đạo và team work năm nay đồng lòng 100%, chuyện khó mấy cũng cân đẹp, không ai phải gánh còng lưng.",
    meaningClassic:
      "Gia đình hòa thuận, yêu thương đong đầy là điểm tựa vững vàng nhất cho mọi thành công trong năm 2027.",
    luckyAction: "Chụp một tấm ảnh thật tươi cùng cả nhà trong dịp Tết.",
  },
  {
    id: "cadao-07",
    title: "Vượt Sóng Hóa Rồng",
    verse: "Chớ thấy sóng cả mà rã tay chèo,\nQua cơn mưa nắng lại trong veo.",
    source: "Ca dao Việt Nam",
    meaningTrend:
      "Có deadline căng hay bug lạ cũng đừng rén, bình tĩnh bấm ga là vượt qua hết — cuối chặng có thưởng to!",
    meaningClassic:
      "Giữ vững bản lĩnh trước thử thách nhỏ đầu năm, nửa cuối năm 2027 sẽ gặt hái trái ngọt xứng đáng.",
    luckyAction: "Viết ra 1 mục tiêu lớn nhất muốn chinh phục trong quý I.",
  },
  {
    id: "kieu-08",
    title: "Trăng Tròn Viên Mãn",
    verse: "Vầng trăng ai xẻ làm đôi,\nNửa in gối chiếc nửa soi dặm trường.",
    source: "Truyện Kiều — Nguyễn Du",
    meaningTrend:
      "Ai đang xa quê hay xa người thương thì 2027 sớm có dịp hội ngộ cực chill, không còn phải ngắm nhau qua màn hình nữa.",
    meaningClassic:
      "Dù ở phương xa vẫn luôn có người nhớ thương và hướng về, năm mới sớm có ngày sum vầy ấm áp.",
    luckyAction: "Gọi video chúc Tết một người thân ở xa.",
  },
  {
    id: "cadao-09",
    title: "Học Một Biết Mười",
    verse: "Đi một ngày đàng, học một sàng khôn,\nMở lòng đón mới, trí thêm vẹn tròn.",
    source: "Tục ngữ Việt Nam",
    meaningTrend:
      "Năm nay học skill mới cực nhanh, biết tận dụng công cụ thông minh để làm ít hưởng nhiều, khá niche mà chất!",
    meaningClassic:
      "Đường học vấn và tri thức rộng mở, tiếp thu nhanh những điều mới mẻ giúp công việc thăng tiến rõ rệt.",
    luckyAction: "Chọn một cuốn sách hay hoặc kỹ năng mới để bắt đầu sau Tết.",
  },
  {
    id: "cadao-10",
    title: "Lộc Non Đâm Chồi",
    verse: "Một cây làm chẳng nên non,\nBa cây chụm lại nên hòn núi cao.",
    source: "Ca dao Việt Nam",
    meaningTrend:
      "Rủ hội bạn thân làm kèo chung năm 2027 đi — đi cùng nhau vừa vui vừa dễ ra lộc, đúng chuẩn cổ điển, tôn trọng!",
    meaningClassic:
      "Sự gắn kết cùng bạn bè và đồng nghiệp sẽ giúp bạn hoàn thành xuất sắc những dự định lớn trong năm mới.",
    luckyAction: "Hẹn ngay một buổi cà phê khai xuân cùng hội bạn thân.",
  },
  {
    id: "kieu-11",
    title: "Tiếng Đàn Hòa Điệu",
    verse: "Trong như tiếng hạc bay qua,\nĐục như nước suối mới sa nửa vời.",
    source: "Truyện Kiều — Nguyễn Du",
    meaningTrend:
      "Sức sáng tạo bùng nổ, đầu óc nảy số liên tục! Thích hợp thử sức với sở thích mới hoặc đi đu concert xả stress.",
    meaningClassic:
      "Tâm hồn thư thái, nhiều cảm hứng mới mẻ trong công việc lẫn nghệ thuật, cuộc sống thêm phần thi vị.",
    luckyAction: "Bật một bản nhạc thật vui và tận hưởng tách trà nóng.",
  },
  {
    id: "cadao-12",
    title: "Bông Sen Tinh Khôi",
    verse: "Trong đầm gì đẹp bằng sen,\nLá xanh bông trắng lại chen nhị vàng.",
    source: "Ca dao Việt Nam",
    meaningTrend:
      "Giữa trăm drama vẫn giữ được cái đầu lạnh và năng lượng sạch, ai nhìn vào cũng phải khen 'Bông đẹp quá kìa!'.",
    meaningClassic:
      "Giữ được sự thanh tao, điềm tĩnh và uy tín cá nhân, được mọi người xung quanh quý mến và tin cậy.",
    luckyAction: "Dọn dẹp góc làm việc thật gọn gàng trước ngày khai xuân.",
  },
  {
    id: "cadao-13",
    title: "Bếp Ấm Cơm Ngon",
    verse: "Đói lòng ăn nửa trái sim,\nUống lưng bát nước đi tìm người thương.",
    source: "Ca dao Việt Nam",
    meaningTrend:
      "Ăn ngon ngủ kỹ là chân ái năm 2027! Đừng bỏ bữa nhé, sức khỏe tốt thì đi bão hay chạy deadline mới bền bỉ được.",
    meaningClassic:
      "Chăm lo tốt cho sức khỏe và bữa cơm hàng ngày, tinh thần phấn chấn thì mọi việc đều hanh thông.",
    luckyAction: "Tự thưởng cho mình một món ngon yêu thích trong dịp Tết.",
  },
  {
    id: "kieu-14",
    title: "Hoa Cười Ngọc Thốt",
    verse: "Hoa cười ngọc thốt đoan trang,\nMây thua nước tóc tuyết nhường màu da.",
    source: "Truyện Kiều — Nguyễn Du",
    meaningTrend:
      "Nhan sắc và thần thái năm Đinh Mùi lên hương rần rần, chụp góc nào cũng ăn ảnh, đăng Locket là sáng bừng màn hình.",
    meaningClassic:
      "Khí sắc rạng rỡ, tươi trẻ và tràn đầy tự tin, mang lại nguồn năng lượng tích cực cho mọi người xung quanh.",
    luckyAction: "Mỉm cười thật tươi trước gương và tự khen bản thân một câu.",
  },
] as const;

export const GRAND_FORTUNES: readonly LuckyFortune[] = [
  {
    id: "thuong-cat-01",
    title: "THƯỢNG CÁT • Mã Đáo Khai Xuân",
    verse: "Chở đầy nắng sớm vào nhà,\nĐinh Mùi rực rỡ nở hoa bốn mùa.",
    source: "Quẻ Đặc Biệt — Quạt Giấy Chàng Sơn",
    meaningTrend:
      "Quẻ VIP nhất hội! 2027 tài lộc – sự nghiệp – sức khỏe đồng loạt nổ hũ, ấn phát tài tay hứng lộc không trượt phát nào!",
    meaningClassic:
      "Đại cát đại lợi toàn diện: gia đạo bình an, sự nghiệp thăng hoa, tài lộc dồi dào suốt cả bốn mùa Đinh Mùi.",
    luckyAction: "Lưu lại quẻ này làm bùa may mắn và chia sẻ niềm vui tới người thân.",
    isGrandFortune: true,
  },
  {
    id: "thuong-cat-02",
    title: "THƯỢNG CÁT • Ngũ Phúc Lâm Môn",
    verse: "Phúc như Đông Hải trường lưu thủy,\nThọ tỷ Nam Sơn bất lão tùng.",
    source: "Đối Xuân Cổ Truyền Việt Nam",
    meaningTrend:
      "Combo 5 sao Phú – Quý – Thọ – Khang – Ninh kích hoạt đầy đủ! Cả năm 2027 sống chất như nước cất.",
    meaningClassic:
      "Năm phúc lành cùng hội tụ: sức khỏe bền bỉ, gia đình hưng thịnh, tâm trí an nhiên và vạn sự hanh thông.",
    luckyAction: "Gửi lời chúc sức khỏe đầu năm đến ông bà và cha mẹ.",
    isGrandFortune: true,
  },
  {
    id: "thuong-cat-03",
    title: "THƯỢNG CÁT • Khai Bút Thành Danh",
    verse: "Bút hoa nở rộ đầu xuân mới,\nDanh toại công thành rạng ánh dương.",
    source: "Quẻ Đặc Biệt — Tò He Xuân La",
    meaningTrend:
      "Mọi kế hoạch ấp ủ từ 2026 sẽ bung lụa rực rỡ trong 2027, đạt thành tựu khiến chính mình cũng phải bất ngờ!",
    meaningClassic:
      "Con đường công danh và học vấn gặp thời tỏa sáng, nỗ lực bền bỉ sẽ được đền đáp xứng đáng vượt mong đợi.",
    luckyAction: "Khai bút viết xuống 3 điều bạn tự hào nhất về bản thân.",
    isGrandFortune: true,
  },
  {
    id: "thuong-cat-04",
    title: "THƯỢNG CÁT • Vạn Dặm Bình An",
    verse: "Gió xuân nâng cánh chim Lạc Việt,\nVạn dặm bình an, lộc đầy tay.",
    source: "Quẻ Đặc Biệt — Trống Đồng Đông Sơn",
    meaningTrend:
      "Vặn ga đi đâu cũng gặp đường thoáng, đèn xanh, thời tiết đẹp và những người bạn tuyệt vời đồng hành!",
    meaningClassic:
      "Mọi chuyến đi và khởi đầu mới trong năm 2027 đều bình an thuận lợi, mang về nhiều niềm vui và tài lộc.",
    luckyAction: "Mở cửa đón nắng sớm đầu năm và hít thở thật sâu.",
    isGrandFortune: true,
  },
] as const;
